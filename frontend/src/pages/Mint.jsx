import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatEther } from 'viem';
import { useConfig, useConnection } from 'wagmi';
import toast from 'react-hot-toast';
import { UploadCloud, Loader2, ShieldAlert, ExternalLink, CheckCircle2, ChevronRight, LayoutDashboard } from 'lucide-react';
import ConnectPrompt from '../components/ui/ConnectPrompt';
import CopyButton from '../components/ui/CopyButton';
import { useListingFee, useSendCall } from '../hooks/useMarket';
import { EXPLORER_URL, SCAI_CHAIN_ID } from '../utils/chain';
import { describeError } from '../utils/errors';
import { checkCall, fetchListingFee, parsePrice } from '../utils/market';
import { createTokenUri } from '../utils/metadata';
import { prepareImage, uploadImage } from '../utils/upload';
import { IMAGE_TYPES } from '../utils/uploadRules';

const EMPTY_FORM = { name: '', description: '', price: '' };
// Only for the trial run before the upload. It is as long as a real address, so the result is the same.
const SAMPLE_IMAGE = `ipfs://${'b'.repeat(59)}`;

const STEPS = {
  CHECKING: { button: 'Checking...', progress: '10%' },
  UPLOADING: { button: 'Uploading...', progress: '40%' },
  WALLET: { button: 'Check Wallet...', progress: '70%' },
  CONFIRMING: { button: 'Confirming...', progress: '95%' },
};

const inputClass = 'w-full bg-[#0B0C10] border border-[#45A29E]/50 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-[#66FCF1] transition-colors disabled:opacity-50';
const labelClass = 'block text-[#C5C6C7] mb-2 font-semibold uppercase text-sm tracking-wider';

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
  const [isMinted, setIsMinted] = useState(false);
  const latestChoice = useRef(0);

  const imageUrl = image?.url;
  useEffect(() => () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
  }, [imageUrl]);

  const setField = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const handleFile = async (e) => {
    const file = e.target.files[0];
    e.target.value = ''; // so that choosing the same file again is noticed
    if (!file) return;
    const choice = ++latestChoice.current;
    setIsPreparing(true); // a large picture takes seconds, and minting now would use the previous one
    try {
      const prepared = await prepareImage(file);
      if (choice !== latestChoice.current) return; // another file was chosen in the meantime
      setImage({ file: prepared.file, url: URL.createObjectURL(prepared.file) });
      if (prepared.notice) toast(prepared.notice);
    } catch (error) {
      if (choice === latestChoice.current) toast.error(error.message);
    } finally {
      if (choice === latestChoice.current) setIsPreparing(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const name = form.name.trim();
    const description = form.description.trim();
    if (!name || !description || !form.price.trim() || !image) return toast.error('Please fill all fields!');
    const price = parsePrice(form.price);
    if (!price) return toast.error('Please enter a valid price greater than 0.');

    toast.dismiss(); // an error of the last try must not cover the result of this one
    try {
      // A trial run before the upload finds a wrong network, missing funds or a text that is too long.
      setStep(STEPS.CHECKING);
      setTxHash(null);
      const value = await fetchListingFee(config);
      const callFor = (uri) => ({ functionName: 'createToken', args: [uri, price], value });
      await checkCall(config, callFor(createTokenUri({ name, description, image: SAMPLE_IMAGE })));

      setStep(STEPS.UPLOADING);
      const uri = createTokenUri({ name, description, image: await uploadImage(image.file) });

      setStep(STEPS.WALLET);
      await sendCall({
        ...callFor(uri),
        onSent: (hash) => {
          setTxHash(hash);
          setStep(STEPS.CONFIRMING);
        },
      });
      setIsMinted(true);
    } catch (error) {
      toast.error(describeError(error, 'Minting failed'));
    } finally {
      setStep(null);
    }
  };

  const reset = () => {
    setIsMinted(false);
    setTxHash(null);
    setForm(EMPTY_FORM);
    setImage(null);
  };

  if (!isConnected) {
    return <ConnectPrompt>You need a wallet to mint an NFT and to receive the money when it is sold.</ConnectPrompt>;
  }

  const isWorking = !!step;
  const attachedText = image ? image.file.name : 'Select Image';
  const explorerLink = `${EXPLORER_URL}/tx/${txHash}`;
  const buttonText = step?.button ?? (chainId === SCAI_CHAIN_ID ? 'MINT & LIST ASSET' : 'Switch to SCAI & Mint');

  return (
    <div className={`py-8 mx-auto px-4 ${isMinted ? 'max-w-[800px]' : 'max-w-2xl'}`}>
      <h1 className="text-2xl md:text-3xl font-bold text-white uppercase tracking-wide mb-10 border-b border-[#45A29E]/30 pb-4">
        {isMinted ? 'Asset Minted' : 'Mint New Asset'}
      </h1>

      {isMinted ? (
        <div className="animate-rise bg-[#1e2024]/80 border border-emerald-500/30 rounded-xl p-5 sm:p-8 backdrop-blur-md text-center space-y-8">
          <div className="w-20 h-20 mx-auto bg-emerald-500/10 rounded-full flex items-center justify-center border border-emerald-500/30 shadow-[0_0_30px_rgba(16,185,129,0.2)]">
            <CheckCircle2 className="w-10 h-10 text-emerald-400" />
          </div>

          <div className="space-y-2">
            <h2 className="text-xl font-bold text-white uppercase">Your NFT Is for Sale</h2>
            <p className="text-gray-400">It is minted and listed on SCAI Mainnet.</p>
          </div>

          <div className="bg-black/40 rounded-lg p-4 sm:p-5 border border-emerald-500/30 text-left">
            <h3 className="text-[#C5C6C7] text-sm font-bold uppercase tracking-wider mb-2">Transaction Hash</h3>
            <code title={txHash} className="block text-white text-lg">
              <span className="hidden lg:inline">{txHash}</span>
              <span className="lg:hidden">{txHash.slice(0, 10)}...{txHash.slice(-8)}</span>
            </code>
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 -ml-2 text-base font-semibold">
              <CopyButton value={txHash} what="Transaction hash">Copy</CopyButton>
              <a href={explorerLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 min-h-11 px-2 rounded-lg text-[#66FCF1] hover:bg-[#66FCF1]/10 transition-colors">
                <ExternalLink size={18} className="shrink-0" /> View on Explorer
              </a>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 pt-4">
            <Link
              to="/my-provenance"
              className="flex-1 bg-[#66FCF1] text-[#0B0C10] border border-[#66FCF1] py-4 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-[#45A29E] transition-all"
            >
              <LayoutDashboard size={18} /> View in Dashboard
            </Link>
            <button
              type="button"
              onClick={reset}
              className="flex-1 text-[#66FCF1] py-4 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-[#66FCF1]/10 transition-all border border-[#66FCF1]"
            >
              Mint Another <ChevronRight size={18} />
            </button>
          </div>
        </div>
      ) : (
        <form
          noValidate
          onSubmit={handleSubmit}
          className="animate-fade bg-[#1e2024]/50 border border-[#45A29E]/30 rounded-xl p-5 sm:p-8 backdrop-blur-sm shadow-2xl space-y-6"
        >
          <div>
            <label htmlFor="mint-name" className={labelClass}>Asset Name</label>
            <input
              id="mint-name"
              disabled={isWorking}
              maxLength={120}
              placeholder="e.g. Sunset over Vellore"
              className={inputClass}
              onChange={setField('name')}
              value={form.name}
            />
          </div>

          <div>
            <label htmlFor="mint-description" className={labelClass}>Description</label>
            <textarea
              id="mint-description"
              disabled={isWorking}
              maxLength={1000}
              placeholder="What is it, and who made it?"
              className={`${inputClass} h-40 resize-none`}
              onChange={setField('description')}
              value={form.description}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label htmlFor="mint-price" className={labelClass}>Price (SCAI)</label>
              <input
                id="mint-price"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                disabled={isWorking}
                placeholder="0.05"
                className={inputClass}
                onChange={setField('price')}
                value={form.price}
              />
            </div>
            <div>
              <span className={labelClass}>Image</span>
              <label className={`flex items-center justify-center w-full h-[52px] border-2 border-[#45A29E]/50 border-dashed rounded-lg bg-[#0B0C10]/50 hover:border-[#66FCF1] focus-within:border-[#66FCF1] transition-all relative overflow-hidden ${isWorking ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer interactive'}`}>
                <span className="text-base text-[#C5C6C7] truncate px-4">
                  {isPreparing ? 'Preparing Image...' : attachedText}
                </span>
                <input disabled={isWorking} type="file" accept={IMAGE_TYPES.join(',')} aria-label="Image" className="sr-only" onChange={handleFile} />
              </label>
            </div>
          </div>

          {image && (
            <div className="relative aspect-square sm:aspect-video rounded-xl overflow-hidden border border-[#45A29E]/20">
              <img src={image.url} alt="Preview" className="w-full h-full object-contain bg-black/40" />
            </div>
          )}

          <div className="space-y-4">
            {listingFee !== undefined && (
              <p className="text-base text-[#C5C6C7]">
                Listing fee: <span className="text-white font-bold">{formatEther(listingFee)} SCAI</span> plus the network fee. The price goes to you in full when the asset is sold.
              </p>
            )}
            <button
              type="submit"
              disabled={isWorking || isPreparing}
              className={`provenance-btn w-full !py-5 gap-3 relative overflow-hidden ${isWorking ? 'grayscale' : ''}`}
            >
              {isWorking && <Loader2 className="w-5 h-5 animate-spin" />}
              <span className="uppercase font-black tracking-widest">{buttonText}</span>
              {isWorking && (
                <div className="absolute bottom-0 left-0 h-1 bg-[#66FCF1] transition-all duration-500" style={{ width: step.progress }} />
              )}
            </button>

            {/* Granular Feedback Alerts */}
            <div aria-live="polite">
              {step === STEPS.UPLOADING && (
                <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl text-blue-400 text-base flex items-center gap-3">
                  <UploadCloud size={20} className="animate-bounce shrink-0" />
                  <span>Uploading the image to IPFS.</span>
                </div>
              )}
              {step === STEPS.WALLET && (
                <div className="p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-xl text-yellow-500 text-base flex items-center gap-3">
                  <ShieldAlert size={20} className="shrink-0" />
                  <span>Please confirm the transaction in your wallet.</span>
                </div>
              )}
              {step === STEPS.CONFIRMING && (
                <div className="p-4 bg-[#66FCF1]/10 border border-[#66FCF1]/20 rounded-xl text-[#66FCF1] text-base ">
                  <div className="flex items-center gap-3">
                    <Loader2 size={20} className="animate-spin shrink-0" />
                    <span className="font-bold">Waiting for the network to confirm.</span>
                  </div>
                  <a href={explorerLink} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 min-h-11 underline underline-offset-4 pl-8">
                    View on Explorer <ExternalLink size={16} className="shrink-0" />
                  </a>
                </div>
              )}
              {!isWorking && txHash && (
                <p className="text-sm text-yellow-500">
                  Your last transaction was not confirmed.{' '}
                  <a href={explorerLink} target="_blank" rel="noopener noreferrer" className="underline">Check it on the explorer</a> before you mint again.
                </p>
              )}
            </div>
          </div>
        </form>
      )}
    </div>
  );
};

export default Mint;
