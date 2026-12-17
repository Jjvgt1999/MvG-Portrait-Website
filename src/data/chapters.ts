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
const polaroid = (
  label: string,
  alt: string,
  rotation: number,
  caption = 'Ut enim ad minim veniam quis nostrud exercitation ullamco.',
): Paragraph => ({
  kind: 'polaroid',
  src: `https://placehold.co/800x1000/f5f1e8/1a1a1a?text=${encodeURIComponent(label).replace(/%20/g, '+')}`,
  alt,
  caption,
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
    title: 'Eröffnungszitat',
    pages: [
      {
        id: 'opening-quote-main',
        title: '',
        paragraphs: [
          {
            kind: 'pullquote',
            content:
              '„Architektur ist, unabhängig davon, wie profan oder anspruchsvoll der Zweck ist, dem sie dient, letztlich die Gesamtheit der durch Menschenhand veränderten Umwelt und damit eine kulturelle Leistung der Menschen.“',
            attribution: 'Meinhard von Gerkan, 1982',
          },
        ],
      },
    ],
  },

  // ---------- PROLOGUE: HERKUNFT, STUDIUM, GRÜNDUNG ----------
  // Texte Riga, Pfarrhaus, Hamburg: Porträtfassung nach der Biografie
  // (Kap. „Kindheit in Riga“ S. 22 ff., „Anthroposophische Rettung“ S. 31 ff.).
  // Seitenangaben je Absatz in den Kommentaren. Studium und Partnerschaft
  // bleiben Platzhalter, bis die Buchseiten ab S. 46 vorliegen.
  {
    id: 'origins',
    label: '1935–1965',
    title: 'Herkunft',
    intro: 'Vom Ostseestrand bei Riga in ein Pfarrhaus der Lüneburger Heide: ein Anfang aus Brüchen.',
    pages: [
      {
        id: 'riga',
        title: 'Riga',
        paragraphs: [
          // S. 22 ff.: Fotoalbum, Geburt 3.1.1935, Eltern, Vater Siemens-Ingenieur aus Moskau
          {
            kind: 'text',
            content:
              'Ein paar Schwarz-Weiß-Fotos mit gezacktem Rand, kaum größer als Briefmarken. Ein junges Paar am Ostseestrand bei Jurmala, ein Baby, Sommer. Viel mehr ist Meinhard von Gerkan von seiner frühen Kindheit nicht geblieben. Er kommt am 3. Januar 1935 in Riga zur Welt, einziges Kind von Arved und Dagmar von Gerkan. Der Vater, Ingenieur bei Siemens, war zwei Jahre zuvor aus Moskau gekommen, zurück zu den baltischen Wurzeln der Familie.',
          },
          polaroid(
            'Jurmala',
            'Familienfoto der von Gerkans am Strand von Jurmala',
            -1.5,
            'Aus dem kleinen Lederalbum: Sommer am Strand von Jurmala.',
          ),
          // S. 22 ff.: „die ambrosischste Zeit“, Meer und Hafen, Umsiedlung 1939 (rund 52.000 Menschen, Warthegau)
          // Posen als nächste Station: Inhaltsverzeichnis S. 26 und S. 31
          {
            kind: 'text',
            content:
              'Das Leben ist einfach, das Meer liegt vor der Tür. Gerkan nennt diese Jahre später „die ambrosischste Zeit“ seiner Jugend. Meer und Hafen lassen ihn nie wieder los: Er wird an der Elbe leben, mit Blick auf den Containerhafen, und an der Ostsee segeln. Doch die Idylle trügt. Im Herbst 1939 werden die Baltendeutschen „ins Reich“ umgesiedelt, rund 52.000 Menschen allein aus Lettland. Die Familie Gerkan kommt nach Posen. Meinhard ist vier Jahre alt.',
          },
        ],
      },
      {
        id: 'parsonage',
        title: 'Ein Pfarrhaus in der Heide',
        paragraphs: [
          // S. 31 ff.: Vollwaise mit elf, Silberlöffel aus dem Koffer aus Posen, Pflegeeltern Hoppe in Düshorn
          {
            kind: 'text',
            content:
              'Kurz nach Kriegsende steht er allein da: elf Jahre alt, Vollwaise, ohne Geld, in fremder Umgebung. Silberlöffel aus dem letzten Koffer, der die Flucht aus Posen überstanden hat, tauscht er bei Bauern gegen Milch, Eier und Speck. Dann ein Glücksfall. Pastor Carl-Justus Hoppe und seine Frau Hedwig nehmen den Jungen in ihr Pfarrhaus in Düshorn bei Walsrode auf. Sie werden ihm Vater und Mutter, so redet er sie noch Jahre später in seinen Briefen an.',
          },
          fullBleed('Pfarrhaus in Düshorn, Lüneburger Heide', 'Düshorn, Lüneburger Heide'),
          // S. 31 ff.: Fahrrad nach Walsrode, Kirchenglocke, Gravensteiner, Lolli-Handel
          {
            kind: 'text',
            content:
              'Paradiesische Zeiten: jeden Tag mit dem Rad zur Schule nach Walsrode, sonntags die Kirchenglocke läuten, Gravensteiner Äpfel im Pfarrgarten. Und schon früh ein Sinn fürs Geschäft. Lollis sind im Dorfladen billiger als in der Stadt, also bietet er sie dem Krämer in Walsrode an, angeblich „direkt in der Fabrik günstig“ besorgt. Glatt gelogen. Der Krämer schlägt trotzdem ein.',
          },
        ],
      },
      {
        id: 'hamburg',
        title: 'Hamburg',
        paragraphs: [
          // S. 31 ff.: Hoppes Anthroposophen, Waldorfschule Hamburg, Epochenunterricht, Reisetagebuch 9. Klasse
          {
            kind: 'text',
            content:
              'Die Hoppes sind Anthroposophen, also schickt der Pflegevater den Jungen auf die Waldorfschule nach Hamburg. Was bleibt, ist der Epochenunterricht: Jedes Fach wird am Stück gelehrt, „wie ein Buch richtig von vorne nach hinten durchgelesen“. Die Dinge aus ihrem Zusammenhang verstehen, nicht aus ihrer Wirkung. Genau so wird er später entwerfen. Im Reisetagebuch der neunten Klasse sitzt der Zeichenstrich schon erstaunlich sicher.',
          },
          // S. 31 ff., wörtliches Zitat Gerkan
          {
            kind: 'pullquote',
            content: '„Bauten werden aus ihrer Funktion heraus entwickelt. Nicht von der reinen Wirkung her.“',
            attribution: 'Meinhard von Gerkan',
          },
          // S. 31 ff.: Beleuchter (5 DM), Abitur 1952 an Latein gescheitert, Abendschule, leeres Lateinblatt, Klaus Nickels
          {
            kind: 'text',
            content:
              'Abends arbeitet er als Beleuchter im Theater, fünf Mark pro Vorstellung. Das Abitur geht schief, ausgerechnet an Latein. Beim zweiten Anlauf an der Abendschule gibt er in Latein ein Blatt ab, auf dem nur sein Name steht, und gleicht mit zwei Einsen in Mathematik und Physik aus. Kalkuliertes Risiko. Sein Schulfreund und späterer Büropartner Klaus Nickels sieht darin schon den Strategen.',
          },
          // S. 31 ff.: Europakolleg (120 Stipendiaten, Hälfte Ausland), Otto Schily, Physik/Jura, Gerda, Studienbeginn Herbst 1956 TU Berlin
          {
            kind: 'text',
            content:
              'Dann drei Jahre der Suche. Im Hamburger Europakolleg kommt die Hälfte der 120 Stipendiaten aus dem Ausland, hier wächst seine Neugier auf fremde Länder und Kulturen. Physik liegt ihm nicht, Jura auch nicht, obwohl sein Zimmernachbar Otto Schily ihn dazu überredet. Dafür lernt er Gerda kennen, die aus der DDR geflohen ist. Im Herbst 1956 beginnt er in Berlin ein Architekturstudium.',
          },
        ],
      },
      {
        id: 'braunschweig-studies',
        title: 'Braunschweig',
        paragraphs: [text(4), polaroid('Braunschweig 1962', 'Von Gerkan an der TU Braunschweig', 2), text(5)],
      },
      {
        id: 'partnership',
        title: 'Die Partnerschaft mit Volkwin Marg',
        paragraphs: [text(1), text(3), quote()],
      },
    ],
  },

  // ---------- GRUNDSATZ: EINFACHHEIT (Tegel) ----------
  {
    id: 'simplicity',
    label: '1965–1974',
    title: 'Einfachheit',
    intro: 'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi.',
    pages: [
      {
        id: 'tegel-competition',
        title: 'Der Wettbewerb für Tegel',
        paragraphs: [text(0), polaroid('Tegel Modell 1965', 'Modell des Tegeler Sechsecks', -2.5), text(2)],
      },
      {
        id: 'tegel-airport',
        title: 'Flughafen Berlin-Tegel',
        paragraphs: [text(3), fullBleed('Flughafen Berlin-Tegel', 'Berlin-Tegel, 1974'), text(4)],
      },
    ],
  },

  // ---------- GRUNDSATZ: STRUKTURELLE ORDNUNG (Leipzig) ----------
  {
    id: 'structural-order',
    label: '1990–1996',
    title: 'Strukturelle Ordnung',
    intro: 'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum.',
    pages: [
      {
        id: 'leipzig',
        title: 'Neue Messe Leipzig',
        paragraphs: [text(5), polaroid('Leipzig 1995', 'Neue Messe Leipzig im Bau', 1), text(1)],
      },
      {
        id: 'glass-hall',
        title: 'Die Glashalle',
        paragraphs: [text(2), fullBleed('Glashalle der Neuen Messe Leipzig', 'Leipziger Messe, 1996'), quote()],
      },
    ],
  },

  // ---------- GRUNDSATZ: VIELFALT UND EINHEIT (Berlin Hbf) ----------
  {
    id: 'diversity-unity',
    label: '1996–2006',
    title: 'Vielfalt in der Einheit',
    intro: 'Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia.',
    pages: [
      {
        id: 'berlin-hauptbahnhof',
        title: 'Berlin Hauptbahnhof',
        paragraphs: [text(0), fullBleed('Berlin Hauptbahnhof', 'Berlin Hauptbahnhof, 2006'), text(3)],
      },
      {
        id: 'one-hand',
        title: 'Eine Handschrift, viele Bauten',
        paragraphs: [text(4), polaroid('Skizzenbuch', 'Skizzen zu mehreren Projekten', -1), text(5)],
      },
    ],
  },

  // ---------- GRUNDSATZ: UNVERWECHSELBARKEIT (China) ----------
  {
    id: 'distinctiveness',
    label: '2000–2015',
    title: 'Unverwechselbarkeit',
    intro: 'Curabitur pretium tincidunt lacus, nulla gravida orci a odio nullam.',
    pages: [
      {
        id: 'china-arrival',
        title: 'Ankunft in China',
        paragraphs: [text(1), polaroid('Peking 2003', 'Im Büro in Peking, 2003', -1)],
      },
      {
        id: 'tianjin',
        title: 'Grand Theatre Tianjin',
        paragraphs: [text(2), fullBleed('Grand Theatre Tianjin', 'Tianjin, 2012'), quote()],
      },
    ],
  },

  // ---------- GRUNDSATZ: DIALOG ----------
  {
    id: 'dialogue',
    label: '1965–2022',
    title: 'Dialog',
    intro: 'Sollicitudin mauris integer in mauris eu nibh euismod gravida lorem.',
    pages: [
      {
        id: 'designing-in-dialogue',
        title: 'Entwerfen im Dialog',
        paragraphs: [text(3), text(4), quote()],
      },
      {
        id: 'the-team',
        title: 'Das Team',
        paragraphs: [text(5), polaroid('Büro Hamburg', 'Das gmp-Büro in Hamburg', 1.5), text(0)],
      },
    ],
  },

  // ---------- DER LEHRER ----------
  {
    id: 'teacher',
    label: '1974–2022',
    title: 'Der Lehrer',
    intro: 'Pharetra est eros bibendum elit nec luctus magna felis sollicitudin.',
    pages: [
      {
        id: 'professor',
        title: 'Professor in Braunschweig',
        paragraphs: [text(1), polaroid('Lehre Braunschweig', 'Lehre an der TU Braunschweig', -2), text(2)],
      },
      {
        id: 'academy',
        title: 'Die Akademie',
        paragraphs: [text(3), text(5)],
      },
    ],
  },

  // ---------- WAS BLEIBT: gmp HEUTE + DREI WEGE ----------
  {
    id: 'what-remains',
    label: 'Heute',
    title: 'Was bleibt',
    intro: 'Integer in mauris eu nibh euismod gravida, lorem ipsum dolor sit amet.',
    pages: [
      {
        id: 'gmp-today',
        title: 'gmp heute',
        paragraphs: [text(4), fullBleed('gmp heute', 'gmp, heute'), text(0)],
      },
      {
        id: 'three-paths',
        title: 'Projekte, Kontakt, Karriere',
        paragraphs: [text(1), text(2)],
      },
    ],
  },

  // ---------- CREDITS ----------
  {
    id: 'credits',
    label: '',
    title: 'Nachweise',
    pages: [
      {
        id: 'credits-main',
        title: 'Nachweise',
        paragraphs: [text(5), text(3)],
      },
    ],
  },
];
