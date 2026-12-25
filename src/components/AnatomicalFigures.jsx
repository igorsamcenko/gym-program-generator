import { useId } from 'react';
import anatomy from '../assets/anatomy-map.webp';
import { MUSCLE, REGION } from '../data/labels.js';

// Shapes are registered to the original 1448 × 1086 artwork. One half of
// each figure is traced; its mirror selects the same anatomical zone.
// The artwork stays neutral: the SVG overlays supply the plan-driven colors.
// Include only exposed portions in each view: posterior muscles may be
// visible at an anterior silhouette, and vice versa. Do not color the
// anterior tibial compartment as calf, or the Achilles tendon as soleus.
// Anatomical reference: OpenStax Anatomy & Physiology, ch. 11
// https://openstax.org/books/anatomy-and-physiology-2e/pages/11-2-naming-skeletal-muscles
const front = [
  // Upper trapezius at the neck/shoulder slope; latissimus at the axillary fold.
  ['back', 'back_thick', 'M329 190 Q350 176 369 165 Q377 158 384 149 Q384 168 374 180 L361 192 Z'],
  ['back', 'back_width', 'M313 281 Q321 293 328 304 Q322 318 317 334 L309 326 Q310 305 313 281 Z'],
  // Posterolateral upper-arm sliver (not the brachialis at the elbow).
  ['triceps', 'tri', 'M253 286 Q241 300 236 316 Q232 329 229 340 L239 350 Q243 327 249 313 L261 299 Z'],
  ['delts', 'delt_side', 'M251 279 Q250 228 287 204 Q309 191 332 197 L311 215 Q283 249 271 286 L260 298 Z'],
  ['delts', 'delt_front', 'M332 196 Q309 216 302 241 L270 285 Q284 273 313 266 Q319 237 342 210 Z'],
  ['chest', 'chest_up', 'M343 200 Q375 188 423 200 L425 234 Q392 221 351 233 L319 249 Q324 216 343 200 Z'],
  ['chest', 'chest_mid', 'M320 249 Q366 220 425 234 L425 285 Q398 311 365 303 Q328 294 316 269 Z'],
  ['biceps', 'bi', 'M313 270 Q281 278 260 308 Q240 342 244 373 Q251 387 263 383 Q291 365 305 327 Q314 294 313 270 Z'],
  ['core', 'core', 'M429 298 Q408 292 382 308 Q370 333 376 359 Q363 382 379 405 L388 441 L401 499 Q414 502 428 501 Z M373 310 Q337 310 323 338 Q336 381 333 417 L332 482 L383 494 Q366 437 365 410 Q354 380 373 310 Z'],
  ['quads', 'quad', 'M319 547 Q345 550 364 561 Q388 574 425 581 Q417 631 402 672 Q395 716 375 745 Q358 756 344 740 Q326 718 312 675 Q294 644 296 605 Q300 566 319 547 Z'],
  // Medial gastrocnemius bulges visibly beside the shin in this stance.
  ['calves', 'calf_gastro', 'M365 800 Q364 820 371 839 Q378 858 369 880 Q363 894 352 908 Q345 891 345 867 Q343 843 354 820 Z'],
  ['calves', 'calf_soleus', 'M352 908 Q349 923 344 941 Q340 950 335 959 L338 936 Q339 919 344 899 Z'],
];
const rear = [
  ['back', 'back_thick', 'M1019 116 Q1004 145 977 161 L933 190 Q960 191 979 213 Q1002 242 1019 284 Z M934 231 Q925 247 918 268 Q934 297 970 295 L997 314 Q991 273 977 238 Z'],
  ['delts', 'delt_side', 'M852 277 Q838 237 869 212 Q899 189 928 195 L911 212 Q873 242 861 283 Z'],
  ['delts', 'delt_rear', 'M928 195 Q950 197 968 216 Q974 239 971 257 L953 248 Q934 228 900 251 L861 283 Q880 225 928 195 Z'],
  ['back', 'back_width', 'M904 285 Q927 299 957 298 L991 314 Q998 335 988 363 Q976 395 963 410 L939 381 Q913 344 903 311 Z'],
  ['back', 'back_low', 'M938 381 Q952 398 963 410 L984 441 Q966 427 938 431 Q932 403 938 381 Z'],
  ['back', 'erect', 'M1018 284 L1001 329 Q1009 361 1000 391 Q984 419 977 440 L1018 495 Z'],
  ['triceps', 'tri', 'M906 270 Q878 279 849 310 Q829 348 833 375 L840 389 Q867 375 884 344 Q903 307 906 270 Z'],
  ['glutes', 'glute', 'M948 458 Q974 450 1000 476 Q1016 491 1019 514 L1018 564 Q1005 580 976 583 Q938 580 923 545 Q916 500 948 458 Z'],
  ['hams', 'ham', 'M930 570 Q955 588 979 584 L1018 575 Q1014 622 999 675 Q989 714 975 749 Q961 771 946 752 Q929 732 920 699 Q904 681 916 645 Q921 615 934 588 L930 570 Z'],
  ['calves', 'calf_gastro', 'M918 772 Q940 769 954 797 Q968 828 962 864 Q954 902 929 908 Q901 910 886 882 Q870 848 890 807 Z'],
  // Visible soleus margins under the gastrocnemius, leaving the central tendon gray.
  ['calves', 'calf_soleus', 'M877 862 Q881 879 894 894 Q900 900 903 910 L905 946 Q897 934 892 920 Q882 897 880 882 Z M951 893 Q948 912 940 932 L927 956 Q931 932 933 909 Q944 903 951 893 Z'],
  // Oblique flank and lateral vastus lateralis can be seen at the rear silhouette.
  ['core', 'core', 'M929 402 Q936 413 944 425 L938 439 Q932 445 926 451 Q925 426 929 402 Z'],
  ['quads', 'quad', 'M904 568 Q899 583 893 611 Q890 641 895 668 Q899 683 903 692 Q904 667 911 643 Q915 614 925 593 L917 581 Z'],
];

export const anatomicalRegions = {
  chest: ['chest_up', 'chest_mid'],
  back: ['back_width', 'back_thick', 'back_low', 'erect'],
  delts: ['delt_front', 'delt_side', 'delt_rear'],
  biceps: ['bi'],
  triceps: ['tri', 'tri_long'],
  quads: ['quad'],
  hams: ['ham'],
  glutes: ['glute'],
  calves: ['calf_gastro', 'calf_soleus'],
  core: ['core'],
};

const visibleRegions = new Set([...front, ...rear].map(([, region]) => region));
export const hasRegionOutline = region => visibleRegions.has(region);

export default function AnatomicalFigures({ band, color, selected, selectedRegion, choose, mode = 'load' }) {
  const id = useId();
  const isAnatomy = mode === 'anatomy';
  const parts = [[front, 428], [rear, 1020]].flatMap(([areas, centre], side) =>
    [false, true].map(mirror => ({
      key: side + '-' + String(mirror),
      view: side === 0 ? 'front' : 'rear',
      transform: mirror ? 'translate(' + (centre * 2) + ' 0) scale(-1 1)' : undefined,
      areas,
    }))
  );
  const focused = (group, region) => group === selected &&
    (!selectedRegion || !visibleRegions.has(selectedRegion) || region === selectedRegion);
  const highlighted = (group, region) => isAnatomy &&
    (focused(group, region) || (!choose && band(group) === 'active'));
  return <span className={'gm-figures gm-anatomy gm-view-' + mode} aria-hidden="true">
    <svg viewBox="96 0 1256 1086" preserveAspectRatio="xMidYMid meet">
      {isAnatomy && <defs>
        <clipPath id={id + '-active'}>
          {parts.flatMap(({ key, transform, areas }) => areas
            .filter(([group, region]) => highlighted(group, region))
            .map(([, region, path]) => <path key={key + '-' + region} d={path} transform={transform} />))}
        </clipPath>
        {/* Tint the original texture, rather than paint a flat polygon over it. */}
        <filter id={id + '-orange'} colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values=".19 .38 .07 0 .48  .10 .26 .04 0 .12  .025 .05 .01 0 .012  0 0 0 1 0" />
        </filter>
      </defs>}
      <g className="gm-base-art"><image id={id + '-art'} href={anatomy} width="1448" height="1086" /></g>
      {isAnatomy && <use href={'#' + id + '-art'} clipPath={'url(#' + id + '-active)'}
        filter={'url(#' + id + '-orange)'} className="gm-orange-art" pointerEvents="none" />}
      {parts.map(({ key, transform, areas, view }) => <g key={key} transform={transform}>
        {areas.map(([group, region, path]) => <path key={region} data-muscle={group} data-region={region} data-view={view}
          className={'gm-zone gm-' + (isAnatomy ? (highlighted(group, region) ? 'active' : 'neutral') : band(group)) +
            (focused(group, region) ? ' gm-zone-selected' : '')}
          d={path} style={!isAnatomy && color ? { '--band': color(group) } : undefined}
          onClick={choose ? () => choose(group, region) : undefined}>
          <title>{REGION[region] || MUSCLE[group]}</title>
        </path>)}
      </g>)}
    </svg>
    {choose && <span className="gm-figure-labels"><span>Спереду</span><span>Ззаду</span></span>}
  </span>;
}
