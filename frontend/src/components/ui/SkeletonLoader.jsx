import { useSlow } from '../../hooks/useSlow';

/** Stands where the first picture of a list will be. */
const SkeletonLoader = () => {
  const isSlow = useSlow('list');

  return (
    <div aria-busy="true" className="grid md:grid-cols-[1.15fr_1fr] items-center gap-x-14 gap-y-8 min-h-svh content-start md:pb-40">
      <div className="aspect-square rounded-lg bg-surface animate-pulse" />
      <p role="status" className="text-xl text-silver">
        {isSlow ? 'The SCAI network is slow at the moment. Still loading...' : 'Loading the pieces...'}
      </p>
    </div>
  );
};

export default SkeletonLoader;
