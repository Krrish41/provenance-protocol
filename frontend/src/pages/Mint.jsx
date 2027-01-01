import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatEther } from 'viem';
import { useConfig, useConnection } from 'wagmi';
import toast from 'react-hot-toast';
import { CheckCircle2, ImagePlus, Loader2, RefreshCw } from 'lucide-react';
import UnderBar from '../components/layout/UnderBar';
import ConnectPrompt from '../components/ui/ConnectPrompt';
import Hash from '../components/ui/Hash';
import { useLight } from '../hooks/useLight';
import { useListingFee, useSendCall } from '../hooks/useMarket';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useSlow } from '../hooks/useSlow';
import Seal from '../seal/Seal';
import { EXPLORER_URL, SCAI_CHAIN_ID } from '../utils/chain';
import { MARKETPLACE_ADDRESS } from '../utils/contract';
import { describeError } from '../utils/errors';
import { formatPrice } from '../utils/format';
import { askListingFee, checkCall, CHECK_TIME, parsePrice, switchToSCAI } from '../utils/market';
import { createTokenUri } from '../utils/metadata';
import { takeCarriedPicture } from '../utils/ownPicture';
import { EXAMPLE_NAMES, suggestNames } from '../utils/suggestNames';
import { prepareImage, uploadImage } from '../utils/upload';
import { IMAGE_TYPES } from '../utils/uploadRules';

const EMPTY_FORM = { name: '', description: '', price: '' };
// Only for the trial run before the upload. It is as long as a real address, so the result is the same.
const SAMPLE_IMAGE = `ipfs://${'b'.repeat(59)}`;

// What the button and the text below it say while a mint is under way, and what they add when it takes long.
const STEPS = {
  SWITCHING: {
    button: 'Check your wallet...',
    text: 'Please switch to SCAI Mainnet in your wallet.',
    slow: 'If no window has opened, click the symbol of your wallet in the browser.',
    progress: 0.05,
  },
  CHECKING: {
    button: 'Trying it out...',
    text: 'Trying the transaction out on SCAI. Nothing is sent yet.',
    slow: `SCAI is slow at the moment. This stops after ${CHECK_TIME / 1000} seconds at the latest.`,
    progress: 0.15,
  },
  UPLOADING: {
    button: 'Uploading...',
    text: 'Uploading the image to IPFS.',
    slow: 'A large image can take a minute.',
    progress: 0.45,
  },
  WALLET: {
    button: 'Check your wallet...',
    text: 'Please confirm the transaction in your wallet.',
    slow: 'If no window has opened, click the symbol of your wallet in the browser.',
    progress: 0.7,
  },
  CONFIRMING: {
    button: 'Confirming...',
    text: 'Waiting for the network to confirm.',
    slow: 'SCAI is slow at the moment. The transaction is sent, and this page keeps watching it.',
    progress: 0.92,
  },
};

/** An example for the empty field: another one at every visit, and a new one every few seconds. */
function useExampleName(isWanted) {
  const [index, setIndex] = useState(() => Math.floor(Math.random() * EXAMPLE_NAMES.length));
  const isStill = useReducedMotion();
  useEffect(() => {
    if (!isWanted || isStill) return;
    const timer = setInterval(() => setIndex((last) => (last + 1) % EXAMPLE_NAMES.length), 3500);
    return () => clearInterval(timer);
  }, [isWanted, isStill]);
  return EXAMPLE_NAMES[index];
}

const IDEAS_AT_ONCE = 3;

const NameIdeas = ({ names, onChoose }) => {
  const [first, setFirst] = useState(0);
  return (
    <div role="group" aria-label="Names that fit the colours of your image" className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="text-base mr-1 basis-full sm:basis-auto">From its colours:</span>
      {names.slice(first, first + IDEAS_AT_ONCE).map((name, index) => (
        <span key={name} className="inline-flex items-center gap-x-2">
          <button type="button" onClick={() => onChoose(name)} className="min-h-11 px-3 rounded-lg border border-line text-base text-lime hover:border-lime transition-colors cursor-pointer">{name}</button>
          {/* In the box of the last name, so that it never stands alone in a line. */}
          {index === IDEAS_AT_ONCE - 1 && (
            <button type="button" aria-label="Other names" onClick={() => setFirst((first + IDEAS_AT_ONCE) % names.length)} className="inline-flex items-center justify-center w-11 h-11 rounded-lg text-lime hover:bg-lime/15 cursor-pointer">
              <RefreshCw size={18} />
            </button>
          )}
        </span>
      ))}
    </div>
  );
};

const Label = ({ htmlFor, children }) => <label htmlFor={htmlFor} className="block mb-2 text-base font-semibold text-white">{children}</label>;

const Mint = () => {
  const { isConnected, chainId } = useConnection();
  const config = useConfig();
  const sendCall = useSendCall();
  const listingFee = useListingFee();

  const [form, setForm] = useState(EMPTY_FORM);
  const [image, setImage] = useState(null); // { file, url }
  const [isPreparing, setIsPreparing] = useState(false);
  const [step, setStep] = useState(null);
  const [txHash, setTxHash] = useState(null);
  const [minted, setMinted] = useState(null); // { tokenId, name, price }
  const [ideas, setIdeas] = useState([]);
  const exampleName = useExampleName(!form.name && !ideas.length);
  const latestChoice = useRef(0);
  const isSlow = useSlow(step?.text ?? null, 8000);

  const imageUrl = image?.url;
  useEffect(() => () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
  }, [imageUrl]);

  const setField = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const light = useLight(imageUrl);

  const takeFile = async (file) => {
    const choice = ++latestChoice.current;
    setIsPreparing(true); // a large picture takes seconds, and minting now would use the previous one
    try {
      const prepared = await prepareImage(file);
      if (choice !== latestChoice.current) return; // another file was chosen in the meantime
      setImage({ file: prepared.file, url: URL.createObjectURL(prepared.file) });
      if (prepared.notice) toast(prepared.notice);
      // Without "await": the ideas are an extra, and minting does not wait for them.
      suggestNames(prepared.file).catch(() => []).then((names) => {
        if (choice === latestChoice.current) setIdeas(names);
      });
    } catch (error) {
      if (choice === latestChoice.current) toast.error(error.message);
    } finally {
      if (choice === latestChoice.current) setIsPreparing(false);
    }
  };

  const handleFile = (e) => {
    const [file] = e.target.files;
    e.target.value = ''; // so that choosing the same file again is noticed
    if (file) takeFile(file);
  };

  // The picture that the visitor has tried out on the start page.
  useEffect(() => {
    const file = takeCarriedPicture();
    if (file) queueMicrotask(() => takeFile(file));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const name = form.name.trim();
    const description = form.description.trim();
    if (!name || !description || !form.price.trim() || !image) return toast.error('Add a name, a description, a price and an image.');
    const price = parsePrice(form.price);
    if (!price) return toast.error('Please enter a valid price greater than 0.');

    toast.dismiss(); // an error of the last try must not cover the result of this one
    try {
      setTxHash(null);
      if (chainId !== SCAI_CHAIN_ID) {
        setStep(STEPS.SWITCHING);
        await switchToSCAI(config);
      }

      // A trial run before the upload finds missing funds or a text that is too long.
      setStep(STEPS.CHECKING);
      const value = await askListingFee(config);
      const callFor = (uri) => ({ functionName: 'createToken', args: [uri, price], value });
      await checkCall(config, callFor(createTokenUri({ name, description, image: SAMPLE_IMAGE })));

      setStep(STEPS.UPLOADING);
      const uri = createTokenUri({ name, description, image: await uploadImage(image.file) });

      setStep(STEPS.WALLET);
      const { tokenId } = await sendCall({
        ...callFor(uri),
        onSent: (hash) => {
          setTxHash(hash);
          setStep(STEPS.CONFIRMING);
        },
      });
      setMinted({ tokenId, name, price: formatPrice(formatEther(price)) });
      window.scrollTo({ top: 0 });
    } catch (error) {
      toast.error(describeError(error, 'Minting failed'));
    } finally {
      setStep(null);
    }
  };

  const reset = () => {
    setMinted(null);
    setTxHash(null);
    setForm(EMPTY_FORM);
    setImage(null);
    setIdeas([]);
  };

  if (!isConnected) {
    return <ConnectPrompt>You need a wallet to mint a piece and to receive the money when it is sold.</ConnectPrompt>;
  }

  const isWorking = !!step;
  const buttonText = step?.button ?? (chainId === SCAI_CHAIN_ID ? 'Mint and put up for sale' : 'Switch to SCAI and mint');

  return (
    <div style={light} className="glow flex-grow [--glow-x:74%]">
      <UnderBar />
      <div className="page grid lg:grid-cols-[1fr_1.05fr] gap-x-16 gap-y-8 pt-10 md:pt-14 pb-20">
        <div className="min-w-0">
          <h1 className="display text-white">{minted ? 'Minted' : 'Mint'}</h1>

          {minted ? (
            <div className="mt-8 md:mt-10">
              <h2 className="flex items-center gap-3 text-xl md:text-2xl font-bold text-good">
                <CheckCircle2 size={32} className="shrink-0" /> Your piece is for sale
              </h2>
              <p className="mt-4 text-lg break-words">
                <strong className="text-white">{minted.name}</strong> is piece {minted.tokenId}, for sale at <strong className="text-white">{minted.price} SCAI</strong>. The hash of the mint is now the edge of its seal.
              </p>
              <div className="mt-7 py-5 border-y border-line">
                <h3 className="text-base">Transaction of the mint</h3>
                <Hash hash={txHash} isShort />
              </div>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to={`/token/${minted.tokenId}`} className="btn-main max-sm:w-full">See its page</Link>
                <Link to="/my-provenance" className="btn max-sm:flex-1">Go to the dashboard</Link>
                <button type="button" onClick={reset} className="btn max-sm:flex-1">Mint another piece</button>
              </div>
            </div>
          ) : (
            <form noValidate onSubmit={handleSubmit} className="mt-8 md:mt-10 space-y-6 max-w-2xl">
              <div>
                <Label htmlFor="mint-name">Name</Label>
                <input id="mint-name" disabled={isWorking} maxLength={120} placeholder={ideas[0] ?? exampleName} className="field" onChange={setField('name')} value={form.name} />
                {!isWorking && ideas.length > 0 && (!form.name || ideas.includes(form.name)) && (
                  <NameIdeas key={imageUrl} names={ideas} onChoose={(name) => setForm({ ...form, name })} />
                )}
              </div>

              <div>
                <Label htmlFor="mint-description">Description</Label>
                <textarea
                  id="mint-description"
                  disabled={isWorking}
                  maxLength={1000}
                  placeholder="What is it, and who made it?"
                  className="field block h-32 resize-none"
                  onChange={setField('description')}
                  value={form.description}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <Label htmlFor="mint-price">Price (SCAI)</Label>
                  <input
                    id="mint-price"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    disabled={isWorking}
                    placeholder="0.05"
                    className="field"
                    onChange={setField('price')}
                    value={form.price}
                  />
                </div>
                <div>
                  <span className="block mb-2 text-base font-semibold text-white">Image</span>
                  <label className={`field flex items-center gap-3 !border-dashed focus-within:!border-lime ${isWorking ? 'cursor-not-allowed text-mist' : 'cursor-pointer hover:!border-lime'}`}>
                    <ImagePlus size={20} className="shrink-0 text-lime" />
                    <span className="truncate">{isPreparing ? 'Preparing the image...' : image?.file.name ?? 'Choose an image'}</span>
                    <input disabled={isWorking} type="file" accept={IMAGE_TYPES.join(',')} aria-label="Image" className="sr-only" onChange={handleFile} />
                  </label>
                </div>
              </div>

              <p className="text-base">
                {listingFee !== undefined && <>Listing fee: <strong className="text-white">{formatEther(listingFee)} SCAI</strong> plus the network fee. </>}
                The price goes to you in full when the piece is sold.
              </p>

              <button type="submit" disabled={isWorking || isPreparing} className="btn-main relative overflow-hidden w-full !min-h-14 !text-lg">
                {isWorking && <Loader2 className="w-5 h-5 animate-spin" />}
                <span>{buttonText}</span>
                {isWorking && <span className="absolute inset-x-0 bottom-0 h-1 bg-lime origin-left transition-transform duration-700" style={{ transform: `scaleX(${step.progress})` }} />}
              </button>

              <div aria-live="polite" className="min-h-14 text-base">
                {step && (
                  <p className="text-white font-semibold">
                    {step.text}
                    {isSlow && <span className="block mt-1 font-normal text-silver">{step.slow}</span>}
                  </p>
                )}
                {step === STEPS.CONFIRMING && (
                  <a href={`${EXPLORER_URL}/tx/${txHash}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-11 text-lime underline underline-offset-4">See the transaction</a>
                )}
                {!isWorking && txHash && (
                  <p className="text-bad">
                    Your last transaction was not confirmed.{' '}
                    <a href={`${EXPLORER_URL}/tx/${txHash}`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Check it on the explorer</a> before you mint again.
                  </p>
                )}
              </div>
            </form>
          )}
        </div>

        <div className="max-lg:order-first lg:sticky lg:top-24 self-start">
          <Seal
            hash={minted ? txHash : null}
            isNew
            picture={imageUrl}
            back={minted ? `Token ${minted.tokenId}\n${minted.name.length > 34 ? `${minted.name.slice(0, 32)}...` : minted.name}\n${MARKETPLACE_ADDRESS}\nSCAI Mainnet` : 'Provenance'}
            label={image ? 'Preview' : undefined}
            className="relative w-full h-[min(92vw,34svh)] lg:h-[min(44vw,76svh)]"
          />
          {!minted && (
            <p className="max-lg:hidden text-center text-base">
              {image ? 'The seal shows the middle of your image. The whole image is stored.' : 'Your image goes under the glass. The mint strikes the edge.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default Mint;
