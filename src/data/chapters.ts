export type ParagraphKind = 'text' | 'pullquote' | 'polaroid' | 'sticky-image';

export type PageData = {
  id: string;
  title: string;
  paragraphs: Paragraph[];
};

export type Paragraph =
  | { kind: 'text'; content: string }
  | { kind: 'pullquote'; content: string; attribution?: string }
  | {
      kind: 'polaroid';
      src: string;
      alt: string;
      caption?: string;
      width: number;
      height: number;
      rotation?: number;
    }
  | {
      kind: 'sticky-image';
      src: string;
      alt: string;
      width: number;
      height: number;
      /** Background color of the full-bleed section. Defaults to 'ink'. */
      background?: 'ink' | 'dust';
      /** Large centered caption overlaid on the background. */
      caption?: string;
    };

export type ChapterData = {
  id: string;
  label: string; // year range — empty for non-chapter sections
  title: string;
  intro?: string; // blue italic headline
  pages: PageData[];
};


export const chapters: ChapterData[] = [
  // ---------- INTRODUCTION ----------
  {
    id: 'intro',
    label: '',
    title: 'Introduction',
    intro: 'Introduction by the Editors',
    pages: [
      {
        id: 'intro-main',
        title: 'Introduction',
        paragraphs: [
          {
            kind: 'text',
            content:
              'Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut. Labore et dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation ullamco. Laboris nisi ut aliquip ex ea commodo consequat duis aute irure dolor in reprehenderit. In voluptate velit esse cillum dolore eu fugiat nulla pariatur excepteur sint occaecat.',
          },
          {
            kind: 'text',
            content:
              'Cupidatat non proident sunt in culpa qui officia. Deserunt mollit anim id est laborum curabitur pretium tincidunt lacus nulla gravida orci a. Odio nullam varius turpis et commodo pharetra est eros bibendum elit nec luctus magna. Felis sollicitudin mauris integer in mauris eu nibh euismod gravida lorem ipsum dolor sit. Amet consectetur.',
          },
          {
            kind: 'text',
            content:
              'Adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna. Aliqua ut enim ad minim veniam quis nostrud exercitation ullamco laboris nisi ut aliquip. Ex ea commodo consequat duis aute irure dolor in reprehenderit in voluptate velit esse. Cillum dolore eu fugiat nulla.',
          },
        ],
      },
    ],
  },

  // ---------- OPENING QUOTE ----------
  {
    id: 'opening-quote',
    label: '',
    title: 'Opening Quote',
    pages: [
      {
        id: 'opening-quote-main',
        title: '',
        paragraphs: [
          {
            kind: 'pullquote',
            content:
              '"Pariatur excepteur sint occaecat cupidatat non proident sunt in. Culpa qui officia deserunt."',
            attribution: 'Meinhard von Gerkan, 1998',
          },
        ],
      },
    ],
  },

  // ---------- 1935–1965 ----------
  {
    id: 'early-years',
    label: '1935–1965',
    title: 'Early Years',
    intro: 'A childhood ended by history, a path discovered in its aftermath.',
    pages: [
      {
        id: 'riga',
        title: 'Riga',
        paragraphs: [
          {
            kind: 'text',
            content:
              'Mollit anim id est laborum curabitur pretium tincidunt lacus nulla. Gravida orci a odio nullam varius turpis et commodo pharetra est eros bibendum elit. Nec luctus magna felis sollicitudin mauris integer in mauris eu nibh euismod gravida lorem. Ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt.',
          },
          {
            kind: 'polaroid',
            src: 'https://placehold.co/800x1000/f5f1e8/1a1a1a?text=Riga+1938',
            alt: 'Von Gerkan family home in Riga',
            caption: 'Ut enim ad minim veniam quis nostrud exercitation ullamco.',
            width: 800,
            height: 1000,
            rotation: -1.5,
          },
          {
            kind: 'text',
            content:
              'Ut labore et dolore magna aliqua ut enim ad. Minim veniam quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat. Nulla pariatur excepteur sint occaecat cupidatat non proident sunt in culpa qui officia.',
          },
        ],
      },
      {
        id: 'war-years',
        title: 'War Years',
        paragraphs: [
          {
            kind: 'text',
            content:
              'Deserunt mollit anim id est laborum curabitur pretium. Tincidunt lacus nulla gravida orci a odio nullam varius turpis et commodo pharetra est. Eros bibendum elit nec luctus magna felis sollicitudin mauris integer in mauris eu nibh. Euismod gravida lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor.',
          },
          {
            kind: 'sticky-image',
            src: 'https://placehold.co/800x600/2a2a2a/444444?text=.',
            alt: 'Hamburg after the war, 1946',
            width: 800,
            height: 600,
            background: 'ink',
            caption: 'Hamburg, 1946',
          },
          {
            kind: 'text',
            content:
              'Incididunt ut labore et dolore magna aliqua ut enim ad minim veniam quis nostrud. Exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat duis aute irure dolor. In reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur excepteur sint. Occaecat cupidatat non proident sunt in culpa qui officia deserunt mollit anim id est. Laborum curabitur pretium tincidunt lacus nulla gravida.',
          },
          {
            kind: 'pullquote',
            content:
              '"Orci a odio nullam varius turpis et commodo pharetra est eros bibendum elit nec. Luctus magna felis."',
          },
        ],
      },
      {
        id: 'braunschweig-studies',
        title: 'Studies in Braunschweig',
        paragraphs: [
          {
            kind: 'text',
            content:
              'Sollicitudin mauris integer in mauris eu nibh euismod gravida lorem ipsum. Dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et. Dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation ullamco laboris nisi. Ut aliquip ex ea commodo consequat duis aute irure dolor in reprehenderit in.',
          },
          {
            kind: 'text',
            content:
              'Voluptate velit esse cillum dolore eu fugiat nulla. Pariatur excepteur sint occaecat cupidatat non proident sunt in culpa qui officia deserunt mollit. Anim id est laborum curabitur pretium tincidunt lacus nulla gravida orci a odio nullam. Varius turpis et commodo pharetra est eros bibendum elit nec luctus magna felis sollicitudin. Mauris integer in mauris eu nibh euismod.',
          },
          {
            kind: 'polaroid',
            src: 'https://placehold.co/800x1000/f5f1e8/1a1a1a?text=Braunschweig+1962',
            alt: 'Von Gerkan at TU Braunschweig',
            caption: 'Laboris nisi ut aliquip ex ea commodo consequat. Duis.',
            width: 800,
            height: 1000,
            rotation: 2,
          },
          {
            kind: 'text',
            content:
              'Gravida lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt. Ut labore et dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation. Ullamco laboris nisi ut aliquip ex ea commodo consequat duis aute irure dolor in. Reprehenderit.',
          },
        ],
      },
    ],
  },

  // ---------- 1965–1985 ----------
  {
    id: 'founding-gmp',
    label: '1965–1985',
    title: 'Founding gmp',
    intro: 'Two young architects, one airport, and the quiet beginning of a practice.',
    pages: [
      {
        id: 'partnership',
        title: 'The Partnership',
        paragraphs: [
          {
            kind: 'text',
            content:
              'In voluptate velit esse cillum dolore eu fugiat nulla pariatur excepteur sint occaecat. Cupidatat non proident sunt in culpa qui officia deserunt mollit anim id est laborum. Curabitur pretium tincidunt lacus nulla gravida orci a odio nullam varius turpis et commodo. Pharetra est eros bibendum elit.',
          },
          {
            kind: 'text',
            content:
              'Nec luctus magna felis sollicitudin mauris integer in mauris. Eu nibh euismod gravida lorem ipsum dolor sit amet consectetur adipiscing elit sed do. Eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim veniam. Quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat duis aute. Irure dolor.',
          },
          {
            kind: 'pullquote',
            content:
              '"In reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur."',
          },
        ],
      },
      {
        id: 'tegel-airport',
        title: 'Berlin-Tegel Airport',
        paragraphs: [
          {
            kind: 'text',
            content:
              'Sint occaecat cupidatat non proident sunt in culpa qui officia deserunt mollit anim. Id est laborum curabitur pretium tincidunt lacus nulla gravida orci a odio nullam varius. Turpis et commodo pharetra est eros bibendum elit nec luctus magna felis.',
          },
          {
            kind: 'sticky-image',
            src: 'https://placehold.co/800x600/555555/666666?text=.',
            alt: 'Berlin-Tegel Airport, 1975',
            width: 800,
            height: 600,
            background: 'ink',
            caption: 'Berlin-Tegel, 1975',
          },
          {
            kind: 'text',
            content:
              'Sollicitudin mauris integer in mauris eu nibh euismod gravida. Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut. Labore et dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation ullamco. Laboris nisi ut aliquip ex ea commodo consequat duis aute irure dolor in reprehenderit. In voluptate velit esse cillum.',
          },
          {
            kind: 'polaroid',
            src: 'https://placehold.co/800x1000/f5f1e8/1a1a1a?text=Tegel+Model+1965',
            alt: 'Tegel hexagon model',
            caption: 'Aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat. Nulla pariatur.',
            width: 800,
            height: 1000,
            rotation: -2.5,
          },
          {
            kind: 'text',
            content:
              'Dolore eu fugiat nulla pariatur excepteur sint occaecat cupidatat. Non proident sunt in culpa qui officia deserunt mollit anim id est laborum curabitur. Pretium tincidunt lacus nulla gravida orci a odio.',
          },
        ],
      },
      {
        id: 'first-decade',
        title: 'The First Decade',
        paragraphs: [
          {
            kind: 'text',
            content:
              'Nullam varius turpis et commodo pharetra est eros bibendum elit nec luctus magna. Felis sollicitudin mauris integer in mauris eu nibh euismod gravida lorem ipsum dolor sit. Amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna. Aliqua ut enim ad minim veniam quis nostrud exercitation ullamco laboris.',
          },
          {
            kind: 'text',
            content:
              'Nisi ut aliquip ex ea commodo consequat duis aute irure. Dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur excepteur. Sint occaecat cupidatat non proident sunt in culpa qui officia deserunt mollit anim id. Est laborum curabitur pretium tincidunt lacus nulla gravida orci a odio nullam varius turpis.',
          },
        ],
      },
    ],
  },

  // ---------- 1985–2000 ----------
  {
    id: 'expansion',
    label: '1985–2000',
    title: 'International Expansion',
    intro: 'The fall of the wall, and the sudden presence of work in places we had never seen.',
    pages: [
      {
        id: 'europe',
        title: 'Europe',
        paragraphs: [
          {
            kind: 'text',
            content:
              'Et commodo pharetra est eros bibendum elit nec luctus magna felis sollicitudin mauris integer. In mauris eu nibh euismod gravida lorem ipsum dolor sit amet consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad. Minim.',
          },
          {
            kind: 'polaroid',
            src: 'https://placehold.co/800x1000/f5f1e8/1a1a1a?text=Stuttgart+1991',
            alt: 'Stuttgart Trade Fair construction',
            caption: 'Excepteur sint occaecat cupidatat non proident.',
            width: 800,
            height: 1000,
            rotation: 1,
          },
          {
            kind: 'text',
            content:
              'Veniam quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat. Nulla pariatur excepteur sint occaecat cupidatat non proident sunt in culpa qui officia deserunt. Mollit anim id est laborum curabitur pretium tincidunt lacus nulla gravida orci a odio. Nullam varius turpis et commodo pharetra.',
          },
        ],
      },
      {
        id: 'leipzig',
        title: 'Leipzig',
        paragraphs: [
          {
            kind: 'text',
            content:
              'Est eros bibendum elit nec luctus magna felis. Sollicitudin mauris integer in mauris eu nibh euismod gravida lorem ipsum dolor sit amet. Consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam quis nostrud exercitation ullamco laboris nisi ut aliquip.',
          },
          {
            kind: 'sticky-image',
            src: 'https://placehold.co/800x600/2a2a2a/444444?text=.',
            alt: 'Leipzig Trade Fair glass hall',
            width: 800,
            height: 600,
            background: 'ink',
            caption: 'Leipziger Messe, 1996',
          },
          {
            kind: 'pullquote',
            content:
              '"Ex ea commodo consequat duis aute irure dolor. In reprehenderit in voluptate velit esse cillum dolore."',
          },
        ],
      },
      {
        id: 'stuttgart',
        title: 'Stuttgart',
        paragraphs: [
          {
            kind: 'text',
            content:
              'Eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt in culpa. Qui officia deserunt mollit anim id est laborum curabitur pretium tincidunt lacus nulla gravida. Orci a odio nullam varius turpis et commodo pharetra est eros bibendum elit nec. Luctus magna felis sollicitudin mauris integer in mauris eu nibh euismod gravida.',
          },
        ],
      },
    ],
  },

  // ---------- 2000–2022 ----------
  {
    id: 'legacy',
    label: '2000–2022',
    title: 'Legacy',
    intro: 'A late career across continents, and a practice handed forward.',
    pages: [
      {
        id: 'china-arrival',
        title: 'Arriving in China',
        paragraphs: [
          {
            kind: 'text',
            content:
              'Lorem ipsum dolor sit amet consectetur adipiscing elit sed. Do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim. Veniam quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat duis. Aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla.',
          },
          {
            kind: 'polaroid',
            src: 'https://placehold.co/800x1000/f5f1e8/1a1a1a?text=Beijing+2003',
            alt: 'At the Beijing office, 2003',
            caption: 'Sunt in culpa qui officia deserunt.',
            width: 800,
            height: 1000,
            rotation: -1,
          },
        ],
      },
      {
        id: 'lingang-nanning',
        title: 'Lingang and Nanning',
        paragraphs: [
          {
            kind: 'text',
            content:
              'Pariatur excepteur sint occaecat cupidatat non proident sunt in culpa qui officia deserunt mollit. Anim id est laborum curabitur pretium tincidunt lacus nulla gravida orci a odio nullam. Varius turpis et commodo pharetra est eros bibendum elit nec luctus magna felis sollicitudin. Mauris integer in mauris eu nibh euismod gravida lorem ipsum dolor sit amet consectetur. Adipiscing elit.',
          },
          {
            kind: 'sticky-image',
            src: 'https://placehold.co/800x600/2a2a2a/444444?text=.',
            alt: 'Lingang master plan',
            width: 800,
            height: 600,
            background: 'ink',
            caption: 'Lingang New City',
          },
        ],
      },
      {
        id: 'tianjin',
        title: 'Tianjin Grand Theatre',
        paragraphs: [
          {
            kind: 'text',
            content:
              'Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut. Enim ad minim veniam quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea. Commodo consequat duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore. Eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt in culpa qui. Officia deserunt mollit anim id est laborum curabitur pretium tincidunt lacus.',
          },
          {
            kind: 'pullquote',
            content:
              '"Nulla gravida orci a odio nullam varius turpis et commodo. Pharetra est eros bibendum elit nec."',
          },
        ],
      },
      {
        id: 'academy',
        title: 'The Academy',
        paragraphs: [
          {
            kind: 'text',
            content:
              'Luctus magna felis sollicitudin mauris integer in mauris. Eu nibh euismod gravida lorem ipsum dolor sit amet consectetur adipiscing elit sed do. Eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim veniam. Quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',
          },
          {
            kind: 'text',
            content:
              'Duis aute irure dolor in reprehenderit in voluptate velit. Esse cillum dolore eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt. In culpa qui officia deserunt mollit anim id est laborum curabitur pretium tincidunt lacus. Nulla gravida orci a odio nullam varius turpis et commodo pharetra est eros bibendum. Elit nec luctus magna felis sollicitudin mauris integer in mauris eu nibh euismod gravida. Lorem.',
          },
        ],
      },
    ],
  },

  // ---------- EVENTS ----------
  {
    id: 'events',
    label: '',
    title: 'Events',
    intro: 'A chronology.',
    pages: [
      {
        id: 'events-main',
        title: 'Chronology',
        paragraphs: [
          {
            kind: 'text',
            content:
              '1935 — Ipsum dolor sit amet consectetur adipiscing elit. 1939 — Sed do eiusmod tempor incididunt ut labore et dolore magna. 1946 — Aliqua ut enim ad minim veniam quis. 1956 — Nostrud exercitation ullamco laboris nisi. 1964 — Ut aliquip ex ea commodo consequat duis aute irure dolor. 1965 — In reprehenderit in voluptate velit esse cillum dolore eu. Fugiat nulla pariatur excepteur. 1975 — Sint occaecat cupidatat non. 1989 — Proident sunt in culpa qui officia deserunt mollit anim. 1996 — Id est laborum curabitur pretium. 1998 — Tincidunt lacus nulla gravida. 2002 — Orci a odio nullam varius turpis. 2007 — Et commodo pharetra est eros bibendum elit nec luctus magna. 2012 — Felis sollicitudin mauris integer. 2018 — In mauris eu nibh euismod gravida. 2020 — Lorem ipsum dolor sit amet consectetur adipiscing elit sed do. 2022 — Eiusmod tempor incididunt ut labore et dolore magna.',
          },
        ],
      },
    ],
  },

  // ---------- CREDITS ----------
  {
    id: 'credits',
    label: '',
    title: 'Credits',
    pages: [
      {
        id: 'credits-main',
        title: 'Credits',
        paragraphs: [
          {
            kind: 'text',
            content:
              'Aliqua ut enim ad minim veniam quis nostrud exercitation ullamco laboris nisi ut aliquip. Ex ea commodo consequat duis aute irure dolor in reprehenderit in voluptate velit esse. Cillum dolore eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt in. Culpa qui officia deserunt mollit anim id est laborum curabitur pretium tincidunt lacus nulla. Gravida orci a odio nullam varius turpis et commodo pharetra est eros bibendum elit. Nec luctus magna felis.',
          },
          {
            kind: 'text',
            content:
              'Sollicitudin mauris integer in mauris eu nibh euismod gravida lorem. Ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore. Et dolore magna aliqua.',
          },
        ],
      },
    ],
  },
];
