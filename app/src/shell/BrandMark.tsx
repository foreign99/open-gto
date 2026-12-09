/**
 * The logo tile on its own: the champagne diamond. Decorative, so it has no alt text; the
 * header logo (see MotionLogo) carries the link's name.
 */
export function LogoMark({ className = 'h-10 w-10' }: { className?: string }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}svg/gto-libre-mark.svg`}
      alt=""
      width="40"
      height="40"
      className={className}
    />
  );
}
