import type { ChapterData, Paragraph, Provenance } from '@/data/chapters';
import { SectionMarker } from '../ui/SectionMarker';
import { PageMarker } from '../ui/PageMarker';
import { ReviewNote } from '../ui/ReviewNote';

// ---------------------------------------------------------------------------
// Segment types — a chapter's paragraphs split into strict section boundaries
// ---------------------------------------------------------------------------

type TextSegment = { kind: 'text-group'; paragraphs: Paragraph[] };
type ImageSegment = { kind: 'image-break'; paragraph: Paragraph };
type QuoteSegment = { kind: 'quote-break'; paragraph: Paragraph };
type Segment = TextSegment | ImageSegment | QuoteSegment;

/** Metadata carried alongside a segment so we know which page it belongs to. */
type AnnotatedSegment = Segment & {
  pageId: string;
  chapterId: string;
  /** True when this is the first segment that carries content for its page. */
  isFirstOfPage: boolean;
  /** Page title (shown as <h3> for pages after the first). */
  pageTitle: string;
  /** Index of the page within the chapter (0 = first page). */
  pageIndex: number;
};

// ---------------------------------------------------------------------------
// Split paragraphs into segments
// ---------------------------------------------------------------------------

function splitParagraphs(paragraphs: Paragraph[]): Segment[] {
  const segments: Segment[] = [];
  let textBuf: Paragraph[] = [];

  const flushText = () => {
    if (textBuf.length > 0) {
      segments.push({ kind: 'text-group', paragraphs: textBuf });
      textBuf = [];
    }
  };

  for (const p of paragraphs) {
    if (p.kind === 'text') {
      textBuf.push(p);
    } else if (p.kind === 'pullquote') {
      flushText();
      segments.push({ kind: 'quote-break', paragraph: p });
    } else {
      // polaroid or sticky-image
      flushText();
      segments.push({ kind: 'image-break', paragraph: p });
    }
  }
  flushText();
  return segments;
}

/** Walk all pages of a chapter and produce an ordered, annotated segment list. */
function buildSegments(chapter: ChapterData): AnnotatedSegment[] {
  const result: AnnotatedSegment[] = [];

  for (let pi = 0; pi < chapter.pages.length; pi++) {
    const page = chapter.pages[pi];
    const segments = splitParagraphs(page.paragraphs);
    let isFirst = true;

    for (const seg of segments) {
      result.push({
        ...seg,
        pageId: page.id,
        chapterId: chapter.id,
        isFirstOfPage: isFirst,
        pageTitle: page.title,
        pageIndex: pi,
      });
      isFirst = false;
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Chapter component — emits multiple <section> elements
// ---------------------------------------------------------------------------

type ChapterProps = {
  chapter: ChapterData;
};

export function Chapter({ chapter }: ChapterProps) {
  const segments = buildSegments(chapter);
  let headerRendered = false;

  return (
    <>
      {segments.map((seg, i) => {
        const isFirst = i === 0;
        // Render chapter header inside the first text section
        const showHeader = !headerRendered && seg.kind === 'text-group';
        if (showHeader) headerRendered = true;

        // Even if there's no text-group first (chapter starts with image/quote),
        // we still need the SectionMarker somewhere
        const showSectionMarker = isFirst;

        if (seg.kind === 'text-group') {
          return (
            <section
              key={`${seg.pageId}-text-${i}`}
              className="bg-section-paper relative"
              data-surface="paper"
              data-scene-type="flow"
              style={{ position: 'relative' }}
            >
              <div className="scene-header-shield" aria-hidden="true" />
              {showSectionMarker && (
                <SectionMarker
                  id={chapter.id}
                  label={chapter.label}
                  title={chapter.title}
                />
              )}
              <div className="scene-content section-pad">
                {seg.isFirstOfPage && (
                  <PageMarker
                    id={seg.pageId}
                    chapterId={seg.chapterId}
                    title={seg.pageTitle}
                  />
                )}
                {showHeader && (
                  <header className="reading-measure mb-16">
                    {chapter.label && (
                      <p className="year-label mb-6">{chapter.label}</p>
                    )}
                    <h2 className="font-serif text-headline">{chapter.title}</h2>
                    {chapter.intro && (
                      <p className="editorial-headline mt-10">{chapter.intro}</p>
                    )}
                  </header>
                )}
                {seg.isFirstOfPage && seg.pageIndex > 0 && seg.pageTitle && (
                  <div className="reading-measure mb-8">
                    <h3 className="font-serif italic text-2xl text-dust">
                      {seg.pageTitle}
                    </h3>
                  </div>
                )}
                {seg.paragraphs.map((p, j) => (
                  <div key={j}>
                    <ReviewNote provenance={(p as { provenance?: Provenance }).provenance} />
                    <p
                      className="reading-measure font-serif mb-7"
                      style={{ fontSize: '1.25rem', lineHeight: 1.7 }}
                    >
                      {(p as { content: string }).content}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          );
        }

        if (seg.kind === 'image-break') {
          const p = seg.paragraph as {
            kind: string;
            src: string;
            alt: string;
            width: number;
            height: number;
            caption?: string;
          };
          return (
            <section
              key={`${seg.pageId}-img-${i}`}
              className="image-break-section bg-section-ink relative"
              data-surface="ink"
              data-scene-type="media"
            >
              <div className="scene-header-shield" aria-hidden="true" />
              {showSectionMarker && (
                <SectionMarker
                  id={chapter.id}
                  label={chapter.label}
                  title={chapter.title}
                />
              )}
              <div className="scene-content scene-content--center scene-content--media">
                {seg.isFirstOfPage && (
                  <PageMarker
                    id={seg.pageId}
                    chapterId={seg.chapterId}
                    title={seg.pageTitle}
                  />
                )}
                <div className="image-break-inner">
                  <img
                    src={p.src}
                    alt={p.alt}
                    width={p.width}
                    height={p.height}
                    loading="lazy"
                    decoding="async"
                    className="image-break-photo"
                    style={{ aspectRatio: `${p.width} / ${p.height}` }}
                  />
                  {p.caption && (
                    <p className="image-break-caption">{p.caption}</p>
                  )}
                </div>
              </div>
            </section>
          );
        }

        if (seg.kind === 'quote-break') {
          const p = seg.paragraph as {
            kind: 'pullquote';
            content: string;
            attribution?: string;
            provenance?: Provenance;
          };
          return (
            <section
              key={`${seg.pageId}-quote-${i}`}
              className="bg-section-ink quote-section relative"
              data-surface="ink"
              data-scene-type="quote"
            >
              <div className="scene-header-shield" aria-hidden="true" />
              {showSectionMarker && (
                <SectionMarker
                  id={chapter.id}
                  label={chapter.label}
                  title={chapter.title}
                />
              )}
              <div className="scene-content scene-content--center scene-content--quote">
                {seg.isFirstOfPage && (
                  <PageMarker
                    id={seg.pageId}
                    chapterId={seg.chapterId}
                    title={seg.pageTitle}
                  />
                )}
                <blockquote
                  className="reading-measure quote-measure text-center"
                >
                  <p
                    className="font-serif italic"
                    style={{
                      fontSize: 'clamp(1.75rem, 3.6vw, 3.25rem)',
                      lineHeight: 1.3,
                    }}
                  >
                    {p.content}
                  </p>
                  {p.attribution && (
                    <cite
                      className="block mt-12 font-sans not-italic tracking-wideish uppercase"
                      style={{
                        fontSize: '0.75rem',
                        color: 'rgba(245, 241, 232, 0.65)',
                      }}
                    >
                      — {p.attribution}
                    </cite>
                  )}
                </blockquote>
                <ReviewNote provenance={p.provenance} />
              </div>
            </section>
          );
        }

        return null;
      })}

      {/* If chapter had no text-group first, render header wasn't shown yet.
          This handles edge cases like a chapter starting with an image. */}
      {!headerRendered && (
        <section
          className="bg-section-paper relative"
          data-surface="paper"
          data-scene-type="flow"
          style={{ position: 'relative' }}
        >
          <div className="scene-header-shield" aria-hidden="true" />
          <div className="scene-content section-pad">
            <header className="reading-measure mb-16">
              {chapter.label && (
                <p className="year-label mb-6">{chapter.label}</p>
              )}
              <h2 className="font-serif text-headline">{chapter.title}</h2>
              {chapter.intro && (
                <p className="editorial-headline mt-10">{chapter.intro}</p>
              )}
            </header>
          </div>
        </section>
      )}
    </>
  );
}
