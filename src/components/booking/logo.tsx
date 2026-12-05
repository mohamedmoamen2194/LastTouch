export function Logo({ className = "h-5 md:h-6 w-auto" }: { className?: string }) {
  return <img src="/logo.svg" alt="LastTouch" className={className} />;
}
