type LogoProps = {
  className?: string;
};

const RING_PATH =
  "M638.7 755.1 L598.9 774.3 L542.4 793.2 L468.2 806.0 L392.5 806.1 L302.8 790.8 L218.0 758.4 L142.2 709.8 L74.7 641.3 L20.3 546.6 L-5.3 441.9 L-0.5 334.5 L52.0 199.9 L151.2 89.8 L285.2 17.7 L438.0 -7.7 L591.1 16.9 L725.8 88.8 L825.5 199.1 L869.8 299.0 L883.6 384.4 L878.2 463.2 L858.4 532.3 L825.2 596.4 L789.5 642.2 L758.3 672.7 L735.3 690.8 L732.5 688.1 L750.9 666.5 L775.8 633.0 L803.1 585.5 L827.9 523.2 L841.5 458.5 L843.2 386.4 L829.2 309.1 L788.3 218.9 L697.8 119.6 L576.3 54.7 L438.0 31.7 L299.4 53.8 L177.2 118.5 L86.2 218.1 L37.4 340.7 L32.5 438.8 L55.1 534.9 L103.4 622.7 L163.7 687.8 L232.0 736.0 L309.9 770.6 L394.4 789.6 L467.2 792.1 L539.7 783.4 L596.3 768.3 L637.3 752.7 Z";

/** FLL Apparel "FA" monogram mark. It uses currentColor, so it follows the text color of its place. */
export function Logo({ className }: LogoProps) {
  return (
    <svg
      className={className ? `logo ${className}` : "logo"}
      viewBox="-11 -51 900 900"
      aria-hidden="true"
      focusable="false"
    >
      <g fill="currentColor">
        <path d={RING_PATH} />
        <rect x="162" y="313" width="198" height="54" rx="6" />
        <rect x="162" y="313" width="74" height="332" rx="8" />
        <rect x="248" y="456" width="197" height="46" rx="6" />
        <path
          d="M345 367 L452 142 Q463 114 498 114 Q533 114 545 142 L798 606 L806 634 L784 690 L744 642 L498 226 L454 300 L448 313 L345 313 Z"
          stroke="currentColor"
          strokeWidth="10"
          strokeLinejoin="round"
        />
        <rect
          x="374"
          y="291"
          width="18"
          height="84"
          rx="5"
          transform="rotate(19 383 333)"
        />
        <rect
          x="419"
          y="289"
          width="18"
          height="84"
          rx="5"
          transform="rotate(19 428 331)"
        />
        <rect x="428" y="313" width="214" height="54" rx="6" />
      </g>
    </svg>
  );
}
