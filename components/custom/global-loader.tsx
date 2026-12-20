// The shapes of public/logo.svg, drawn inline so there's no image to wait for.
export default function GlobalLoader() {
  return (
    <div
      role="status"
      className="fixed inset-0 z-[999] flex flex-col items-center justify-center gap-5 bg-[#eaebed]"
    >
      <svg
        viewBox="0 0 256 256"
        aria-hidden
        className="size-20 rounded-[22px] shadow-[0_12px_32px_-8px_rgba(0,0,0,0.25)]"
      >
        <rect width="256" height="256" rx="56" className="fill-zinc-900" />
        <path
          d="M109 55Q128 35 147 55L196 112Q206 124 200 134Q195 143 182 143H74Q61 143 56 134Q50 124 60 112Z"
          className="loader-shape fill-primary"
        />
        <circle cx="87" cy="190" r="27" className="loader-shape fill-white [animation-delay:150ms]" />
        <rect x="128" y="163" width="74" height="54" rx="22" className="loader-shape fill-white [animation-delay:300ms]" />
      </svg>

      <p className="text-sm font-black uppercase tracking-[0.25em] text-zinc-900">
        Korp Rentals
      </p>
      <span className="sr-only">Loading</span>
    </div>
  );
}
