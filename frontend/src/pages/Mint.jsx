import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatEther } from 'viem';
import { useConfig, useConnection } from 'wagmi';
import toast from 'react-hot-toast';
import { UploadCloud, Loader2, ShieldAlert, ExternalLink, CheckCircle2, ChevronRight, LayoutDashboard } from 'lucide-react';
import ConnectPrompt from '../components/ui/ConnectPrompt';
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
  UPLOADING: { button: 'Uploading to IPFS...', progress: '40%' },
  WALLET: { button: 'Confirm in Wallet...', progress: '70%' },
  CONFIRMING: { button: 'Inscribing on Chain...', progress: '95%' },
};

const inputClass = 'w-full bg-[#0B0C10] border border-[#45A29E]/50 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-[#66FCF1] transition-colors disabled:opacity-50';
const labelClass = 'block text-[#C5C6C7] mb-2 font-semibold uppercase text-xs tracking-widest';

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
    return <ConnectPrompt>Please connect your wallet to access the Provenance Minting Terminal.</ConnectPrompt>;
  }

  const isWorking = !!step;
  const attachedText = image ? `Attached: ${image.file.name}` : 'Select Image';
  const explorerLink = `${EXPLORER_URL}/tx/${txHash}`;
  const buttonText = step?.button ?? (chainId === SCAI_CHAIN_ID ? 'MINT & LIST ASSET' : 'Switch to SCAI & Mint');

  return (
    <div className="py-8 max-w-2xl mx-auto px-4">
      <h1 className="text-3xl md:text-5xl font-bold text-white uppercase tracking-wide mb-10 border-b border-[#45A29E]/30 pb-4">
        {isMinted ? 'Asset Verified' : 'Mint New Asset'}
      </h1>

      {isMinted ? (
        <div className="animate-rise bg-[#1e2024]/80 border border-emerald-500/30 rounded-2xl p-8 backdrop-blur-md text-center space-y-8">
          <div className="w-20 h-20 mx-auto bg-emerald-500/10 rounded-full flex items-center justify-center border border-emerald-500/30 shadow-[0_0_30px_rgba(16,185,129,0.2)]">
            <CheckCircle2 className="w-10 h-10 text-emerald-400" />
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-white uppercase">Protocol Inscription Complete</h2>
            <p className="text-gray-400">Your asset is minted and listed for sale on SCAI Mainnet.</p>
          </div>

          <div className="bg-black/40 rounded-xl p-4 border border-emerald-500/10 flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-gray-500 uppercase font-bold">Transaction Hash</span>
              <a href={explorerLink} target="_blank" rel="noopener noreferrer" className="text-emerald-400 flex items-center gap-1 hover:underline">
                View on Explorer <ExternalLink size={12} />
              </a>
            </div>
            <code className="text-[10px] text-gray-400 break-all bg-black/20 p-2 rounded border border-white/5">{txHash}</code>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 pt-4">
            <Link
              to="/my-provenance"
              className="flex-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 py-4 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-emerald-500/30 transition-all"
            >
              <LayoutDashboard size={18} /> View in Dashboard
            </Link>
            <button
              type="button"
              onClick={reset}
              className="flex-1 bg-white/5 text-white py-4 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-white/10 transition-all border border-white/10"
            >
              Mint Another <ChevronRight size={18} />
            </button>
          </div>
        </div>
      ) : (
        <form
          noValidate
          onSubmit={handleSubmit}
          className="animate-fade bg-[#1e2024]/50 border border-[#45A29E]/30 rounded-xl p-8 backdrop-blur-sm shadow-2xl space-y-6"
        >
          <div>
            <label htmlFor="mint-name" className={labelClass}>Asset Name</label>
            <input
              id="mint-name"
              disabled={isWorking}
              maxLength={120}
              placeholder="e.g. Genesis Protocol Core"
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
              placeholder="Describe the authenticity and provenance of this asset..."
              className={`${inputClass} h-32 resize-none`}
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
              <span className={labelClass}>Media Integrity</span>
              <label className={`flex items-center justify-center w-full h-[52px] border-2 border-[#45A29E]/50 border-dashed rounded-lg bg-[#0B0C10]/50 hover:border-[#66FCF1] focus-within:border-[#66FCF1] transition-all relative overflow-hidden ${isWorking ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer interactive'}`}>
                <span className="text-xs text-gray-400 font-bold uppercase truncate px-4">
                  {isPreparing ? 'Preparing Image...' : attachedText}
                </span>
                <input disabled={isWorking} type="file" accept={IMAGE_TYPES.join(',')} aria-label="Image" className="sr-only" onChange={handleFile} />
              </label>
            </div>
          </div>

          {image && (
            <div className="relative aspect-video rounded-xl overflow-hidden border border-[#45A29E]/20">
              <img src={image.url} alt="Preview" className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
            </div>
          )}

          <div className="space-y-4">
            {listingFee !== undefined && (
              <p className="text-xs text-[#C5C6C7]/70">
                Listing fee: <span className="text-[#66FCF1]">{formatEther(listingFee)} SCAI</span> plus the network fee. The price goes to you in full when the asset is sold.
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
                <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl text-blue-400 text-xs flex items-center gap-3">
                  <UploadCloud size={16} className="animate-bounce" />
                  <span>SYNCHRONIZING MEDIA TO IPFS GATEWAY...</span>
                </div>
              )}
              {step === STEPS.WALLET && (
                <div className="p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-xl text-yellow-500 text-xs flex items-center gap-3">
                  <ShieldAlert size={16} className="animate-pulse" />
                  <span>AWAITING WALLET SIGNATURE. PLEASE CONFIRM TRANSACTION.</span>
                </div>
              )}
              {step === STEPS.CONFIRMING && (
                <div className="p-4 bg-[#66FCF1]/10 border border-[#66FCF1]/20 rounded-xl text-[#66FCF1] text-xs space-y-2">
                  <div className="flex items-center gap-3">
                    <Loader2 size={16} className="animate-spin" />
                    <span className="font-bold">INSCRIBING ON BLOCKCHAIN...</span>
                  </div>
                  <a href={explorerLink} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 opacity-70 hover:opacity-100 transition-opacity underline pl-7">
                    Live Network Monitor <ExternalLink size={12} />
                  </a>
                </div>
              )}
              {!isWorking && txHash && (
                <p className="text-xs text-yellow-500">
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
