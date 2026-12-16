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


// ---------------------------------------------------------------------------
// Placeholder copy. Chapter and page headings are real; all running text is
// Lorem Ipsum until the verified texts from the original sources arrive.
// ---------------------------------------------------------------------------

const L = [
  'Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut. Labore et dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation ullamco. Laboris nisi ut aliquip ex ea commodo consequat duis aute irure dolor in reprehenderit. In voluptate velit esse cillum dolore eu fugiat nulla pariatur excepteur sint occaecat.',
  'Cupidatat non proident sunt in culpa qui officia. Deserunt mollit anim id est laborum curabitur pretium tincidunt lacus nulla gravida orci a. Odio nullam varius turpis et commodo pharetra est eros bibendum elit nec luctus magna. Felis sollicitudin mauris integer in mauris eu nibh euismod gravida lorem ipsum dolor sit. Amet consectetur.',
  'Mollit anim id est laborum curabitur pretium tincidunt lacus nulla. Gravida orci a odio nullam varius turpis et commodo pharetra est eros bibendum elit. Nec luctus magna felis sollicitudin mauris integer in mauris eu nibh euismod gravida lorem. Ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt.',
  'Ut labore et dolore magna aliqua ut enim ad. Minim veniam quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat. Nulla pariatur excepteur sint occaecat cupidatat non proident sunt in culpa qui officia.',
  'Sollicitudin mauris integer in mauris eu nibh euismod gravida lorem ipsum. Dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et. Dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation ullamco laboris nisi. Ut aliquip ex ea commodo consequat duis aute irure dolor in reprehenderit in.',
  'Nullam varius turpis et commodo pharetra est eros bibendum elit nec luctus magna. Felis sollicitudin mauris integer in mauris eu nibh euismod gravida lorem ipsum dolor sit. Amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna. Aliqua ut enim ad minim veniam quis nostrud exercitation ullamco laboris.',
];
const Q = '"Orci a odio nullam varius turpis et commodo pharetra est eros bibendum elit nec. Luctus magna felis."';

const text = (i: number): Paragraph => ({ kind: 'text', content: L[i % L.length] });
const quote = (attribution?: string): Paragraph => ({ kind: 'pullquote', content: Q, attribution });
const polaroid = (label: string, alt: string, rotation: number): Paragraph => ({
  kind: 'polaroid',
  src: `https://placehold.co/800x1000/f5f1e8/1a1a1a?text=${encodeURIComponent(label).replace(/%20/g, '+')}`,
  alt,
  caption: 'Ut enim ad minim veniam quis nostrud exercitation ullamco.',
  width: 800,
  height: 1000,
  rotation,
});
const fullBleed = (alt: string, caption: string): Paragraph => ({
  kind: 'sticky-image',
  src: 'https://placehold.co/800x600/2a2a2a/444444?text=.',
  alt,
  width: 800,
  height: 600,
  background: 'ink',
  caption,
});

// Year labels are working values from the storyline concept (16.12.2026)
// and still have to be checked against the original sources.
export const chapters: ChapterData[] = [
  // ---------- OPENING QUOTE (Einstieg, rendered by OpeningQuote) ----------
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

  // ---------- PROLOGUE: HERKUNFT, STUDIUM, GRÜNDUNG ----------
  {
    id: 'origins',
    label: '1935–1965',
    title: 'Origins',
    intro: 'A childhood ended by history, a path discovered in its aftermath.',
    pages: [
      {
        id: 'riga',
        title: 'Riga',
        paragraphs: [text(2), polaroid('Riga 1938', 'Von Gerkan family home in Riga', -1.5), text(3)],
      },
      {
        id: 'flight',
        title: 'Flight and War Years',
        paragraphs: [text(0), fullBleed('Hamburg after the war, 1946', 'Hamburg, 1946'), text(1)],
      },
      {
        id: 'braunschweig-studies',
        title: 'Studies in Braunschweig',
        paragraphs: [text(4), polaroid('Braunschweig 1962', 'Von Gerkan at TU Braunschweig', 2), text(5)],
      },
      {
        id: 'partnership',
        title: 'The Partnership with Volkwin Marg',
        paragraphs: [text(1), text(3), quote()],
      },
    ],
  },

  // ---------- GRUNDSATZ: EINFACHHEIT (Tegel) ----------
  {
    id: 'simplicity',
    label: '1965–1974',
    title: 'Simplicity',
    intro: 'Two young architects, one airport, and an idea reduced to its essence.',
    pages: [
      {
        id: 'tegel-competition',
        title: 'The Tegel Competition',
        paragraphs: [text(0), polaroid('Tegel Model 1965', 'Tegel hexagon model', -2.5), text(2)],
      },
      {
        id: 'tegel-airport',
        title: 'Berlin-Tegel Airport',
        paragraphs: [text(3), fullBleed('Berlin-Tegel Airport', 'Berlin-Tegel, 1974'), text(4)],
      },
    ],
  },

  // ---------- GRUNDSATZ: STRUKTURELLE ORDNUNG (Leipzig) ----------
  {
    id: 'structural-order',
    label: '1990–1996',
    title: 'Structural Order',
    intro: 'Construction as form: after the fall of the wall, a hall of glass and steel.',
    pages: [
      {
        id: 'leipzig',
        title: 'Leipzig Trade Fair',
        paragraphs: [text(5), polaroid('Leipzig 1995', 'Leipzig Trade Fair under construction', 1), text(1)],
      },
      {
        id: 'glass-hall',
        title: 'The Glass Hall',
        paragraphs: [text(2), fullBleed('Leipzig Trade Fair glass hall', 'Leipziger Messe, 1996'), quote()],
      },
    ],
  },

  // ---------- GRUNDSATZ: VIELFALT UND EINHEIT (Berlin Hbf) ----------
  {
    id: 'diversity-unity',
    label: '1996–2006',
    title: 'Diversity and Unity',
    intro: 'Many buildings, many places, one recognisable hand.',
    pages: [
      {
        id: 'berlin-hauptbahnhof',
        title: 'Berlin Central Station',
        paragraphs: [text(0), fullBleed('Berlin Hauptbahnhof', 'Berlin Hauptbahnhof, 2006'), text(3)],
      },
      {
        id: 'one-hand',
        title: 'One Hand, Many Buildings',
        paragraphs: [text(4), polaroid('Sketchbook', 'Sketches of several projects', -1), text(5)],
      },
    ],
  },

  // ---------- GRUNDSATZ: UNVERWECHSELBARKEIT (China) ----------
  {
    id: 'distinctiveness',
    label: '2000–2015',
    title: 'Distinctiveness',
    intro: 'Places with an identity of their own, far from where it all began.',
    pages: [
      {
        id: 'china-arrival',
        title: 'Arriving in China',
        paragraphs: [text(1), polaroid('Beijing 2003', 'At the Beijing office, 2003', -1)],
      },
      {
        id: 'tianjin',
        title: 'Tianjin Grand Theatre',
        paragraphs: [text(2), fullBleed('Tianjin Grand Theatre', 'Tianjin, 2012'), quote()],
      },
    ],
  },

  // ---------- GRUNDSATZ: DIALOG ----------
  {
    id: 'dialogue',
    label: '1965–2022',
    title: 'Dialogue',
    intro: 'Designing as a conversation: with partners, with clients, with the team.',
    pages: [
      {
        id: 'designing-in-dialogue',
        title: 'Designing in Dialogue',
        paragraphs: [text(3), text(4), quote()],
      },
      {
        id: 'the-team',
        title: 'The Team',
        paragraphs: [text(5), polaroid('Studio Hamburg', 'The gmp studio in Hamburg', 1.5), text(0)],
      },
    ],
  },

  // ---------- DER LEHRER ----------
  {
    id: 'teacher',
    label: '1974–2022',
    title: 'The Teacher',
    intro: 'Passing on what he had learned, to students and to a new generation.',
    pages: [
      {
        id: 'professor',
        title: 'Professor in Braunschweig',
        paragraphs: [text(1), polaroid('Braunschweig Studio', 'Teaching at TU Braunschweig', -2), text(2)],
      },
      {
        id: 'academy',
        title: 'The Academy',
        paragraphs: [text(3), text(5)],
      },
    ],
  },

  // ---------- WAS BLEIBT: gmp HEUTE + DREI WEGE ----------
  {
    id: 'what-remains',
    label: 'Today',
    title: 'What Remains',
    intro: 'A practice that carries his attitude forward.',
    pages: [
      {
        id: 'gmp-today',
        title: 'gmp Today',
        paragraphs: [text(4), fullBleed('gmp today', 'gmp, today'), text(0)],
      },
      {
        id: 'three-paths',
        title: 'Projects, Contact, Careers',
        paragraphs: [text(1), text(2)],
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
        paragraphs: [text(5), text(3)],
      },
    ],
  },
];
