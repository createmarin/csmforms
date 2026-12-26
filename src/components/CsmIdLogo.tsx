interface CsmIdLogoProps {
  className?: string;
  alt?: string;
}

export function CsmIdLogo({
  className = 'inline-block h-[1.55em] w-auto align-[-0.36em] mx-0.5 object-contain',
  alt = 'CSM-ID',
}: CsmIdLogoProps) {
  return (
    <img
      src="/assets/aistudio/CSM-ID_______3c9593d1.png"
      alt={alt}
      className={className}
    />
  );
}
