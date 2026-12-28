import {
  CheckCircle,
  ClockCounterClockwise,
  DotsSixVertical,
  Eye,
  HandPointing,
  Layout,
  LockSimple,
} from '@phosphor-icons/react';

interface TutorialStepVisualProps {
  stepIndex: number;
  isViewer: boolean;
}

const TORN_NOTE_CLIP =
  'polygon(1% 4%, 14% 1%, 28% 3%, 45% 0%, 63% 3%, 79% 1%, 98% 4%, 99% 25%, 97% 52%, 99% 78%, 97% 97%, 81% 99%, 61% 96%, 42% 99%, 22% 96%, 3% 98%, 1% 74%, 2% 48%, 0% 24%)';

function PhotoScene() {
  return (
    <div className="flex h-full w-full items-center justify-center gap-2.5 px-3">
      {/* Poster */}
      <div
        className="tour-fan-in flex flex-col items-center gap-1"
        style={{
          ['--fan-rot' as string]: '-5deg',
          ['--fan-y' as string]: '2px',
          animationDelay: '0ms',
        }}
      >
        <div
          className="h-[58px] w-[46px] overflow-hidden rounded-[3px]"
          style={{ boxShadow: 'var(--shadow-piece)', backgroundColor: 'var(--color-paper)' }}
        >
          <img
            src="/sample-assets/poster-botanical.jpg"
            alt=""
            width={46}
            height={58}
            draggable={false}
            className="h-full w-full object-cover"
          />
        </div>
        <span className="text-[9px] font-semibold" style={{ color: 'var(--color-ink-muted)' }}>
          Poster
        </span>
      </div>

      {/* Loose print */}
      <div
        className="tour-fan-in flex flex-col items-center gap-1"
        style={{
          ['--fan-rot' as string]: '3deg',
          ['--fan-y' as string]: '-2px',
          animationDelay: '60ms',
        }}
      >
        <div
          className="h-[56px] w-[46px] overflow-hidden rounded-[2px] p-[3px]"
          style={{
            boxShadow: 'var(--shadow-piece)',
            backgroundColor: 'var(--color-paper)',
            border: '1px solid var(--color-border)',
          }}
        >
          <img
            src="/sample-assets/print-ceramics.jpg"
            alt=""
            width={40}
            height={50}
            draggable={false}
            className="h-full w-full object-cover"
          />
        </div>
        <span className="text-[9px] font-semibold" style={{ color: 'var(--color-ink-muted)' }}>
          Print
        </span>
      </div>

      {/* Polaroid */}
      <div
        className="tour-fan-in flex flex-col items-center gap-1"
        style={{
          ['--fan-rot' as string]: '-2deg',
          ['--fan-y' as string]: '1px',
          animationDelay: '120ms',
        }}
      >
        <div
          className="flex h-[60px] w-[48px] flex-col rounded-[3px] px-[3px] pt-[3px] pb-[2px]"
          style={{
            boxShadow: 'var(--shadow-piece)',
            backgroundColor: 'var(--color-polaroid-frame)',
            border: '1px solid var(--color-border)',
          }}
        >
          <img
            src="/sample-assets/polaroid-coffee.jpg"
            alt=""
            width={42}
            height={42}
            draggable={false}
            className="h-[41px] w-full shrink-0 rounded-[1px] object-cover"
          />
          <span
            className="mt-[1px] text-center text-[8px] leading-none"
            style={{ fontFamily: 'var(--font-hand)', color: 'var(--color-polaroid-ink)' }}
          >
            mornings
          </span>
        </div>
        <span className="text-[9px] font-semibold" style={{ color: 'var(--color-ink-muted)' }}>
          Polaroid
        </span>
      </div>

      {/* Die-cut sticker */}
      <div
        className="tour-fan-in flex flex-col items-center gap-1"
        style={{
          ['--fan-rot' as string]: '5deg',
          ['--fan-y' as string]: '-1px',
          animationDelay: '180ms',
        }}
      >
        <div
          className="h-[58px] w-[46px] overflow-hidden rounded-t-full rounded-b-lg p-[3px]"
          style={{
            backgroundColor: 'var(--color-paper)',
            boxShadow: 'var(--shadow-piece)',
          }}
        >
          <img
            src="/sample-assets/polaroid-hills.jpg"
            alt=""
            width={40}
            height={52}
            draggable={false}
            className="h-full w-full rounded-t-full rounded-b-md object-cover"
          />
        </div>
        <span className="text-[9px] font-semibold" style={{ color: 'var(--color-ink-muted)' }}>
          Sticker
        </span>
      </div>
    </div>
  );
}

function NoteScene() {
  return (
    <div className="flex h-full w-full items-center justify-center gap-5 px-4">
      <div className="relative" style={{ transform: 'rotate(-2.5deg)', filter: 'var(--shadow-torn)' }}>
        {/* Striped washi tape */}
        <span
          className="absolute -top-2 left-1/2 z-10 h-3.5 w-11 -translate-x-1/2 rounded-[1px]"
          style={{
            transform: 'rotate(2deg)',
            backgroundColor: 'var(--color-pastel-blush)',
            opacity: 0.9,
            backgroundImage:
              'repeating-linear-gradient(-45deg, transparent 0 4px, rgba(255,253,249,0.55) 4px 7px)',
          }}
        />
        <div
          className="flex h-[68px] w-[124px] items-center justify-center px-3 pt-2"
          style={{
            backgroundColor: 'var(--color-pastel-butter)',
            clipPath: TORN_NOTE_CLIP,
          }}
        >
          <span
            className="flex items-center text-[17px] font-medium leading-none"
            style={{ fontFamily: 'var(--font-hand)', color: 'var(--color-ink)' }}
          >
            slow mornings
            <span
              className="tour-caret ml-0.5 inline-block h-4 w-[1.5px] rounded-full"
              style={{ backgroundColor: 'var(--color-accent-butter-deep)' }}
            />
          </span>
        </div>
      </div>

      {/* Mini pastel swatches + Enter hint */}
      <div className="flex flex-col items-start gap-2">
        <div className="flex items-center gap-1.5">
          <span
            className="h-4 w-4 rounded-full"
            style={{
              backgroundColor: 'var(--color-pastel-blush)',
              border: '1px solid var(--color-border-strong)',
            }}
          />
          <span
            className="h-4 w-4 rounded-full"
            style={{
              backgroundColor: 'var(--color-pastel-butter)',
              border: '2px solid var(--color-selection)',
            }}
          />
          <span
            className="h-4 w-4 rounded-full"
            style={{
              backgroundColor: 'var(--color-pastel-sage)',
              border: '1px solid var(--color-border-strong)',
            }}
          />
        </div>
        <span
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold"
          style={{
            backgroundColor: 'var(--color-paper)',
            border: '1px solid var(--color-border)',
            color: 'var(--color-ink-muted)',
            boxShadow: '0 1px 0 var(--color-border)',
          }}
        >
          Enter ↵
        </span>
      </div>
    </div>
  );
}

function MoveResizeScene({ isViewer }: { isViewer: boolean }) {
  return (
    <div className="relative flex h-full w-full items-center justify-center px-4">
      <div className="tour-nudge relative flex flex-col items-center">
        <div
          className="relative rounded-[4px] p-1.5"
          style={
            isViewer
              ? undefined
              : {
                  border: '1.5px solid var(--color-selection)',
                  backgroundColor: 'rgba(140, 98, 104, 0.05)',
                }
          }
        >
          {/* Corner resize dots for editor/guest mode */}
          {!isViewer && (
            <>
              <span
                className="absolute -top-[4px] -left-[4px] h-2 w-2 rounded-full"
                style={{
                  backgroundColor: 'var(--color-paper)',
                  border: '1.5px solid var(--color-selection)',
                }}
              />
              <span
                className="absolute -top-[4px] -right-[4px] h-2 w-2 rounded-full"
                style={{
                  backgroundColor: 'var(--color-paper)',
                  border: '1.5px solid var(--color-selection)',
                }}
              />
              <span
                className="absolute -bottom-[4px] -left-[4px] h-2 w-2 rounded-full"
                style={{
                  backgroundColor: 'var(--color-paper)',
                  border: '1.5px solid var(--color-selection)',
                }}
              />
              <span
                className="absolute -right-[4px] -bottom-[4px] h-2 w-2 rounded-full"
                style={{
                  backgroundColor: 'var(--color-paper)',
                  border: '1.5px solid var(--color-selection)',
                }}
              />
            </>
          )}

          {/* Mini Polaroid */}
          <div
            className="flex h-[58px] w-[52px] flex-col rounded-[2px] px-[3px] pt-[3px] pb-[2px]"
            style={{
              backgroundColor: 'var(--color-polaroid-frame)',
              boxShadow: 'var(--shadow-piece)',
              border: '1px solid var(--color-border)',
            }}
          >
            <img
              src="/sample-assets/polaroid-hills.jpg"
              alt=""
              width={44}
              height={40}
              draggable={false}
              className="h-[40px] w-full rounded-[1px] object-cover"
            />
            <span
              className="mt-[1px] text-center text-[8px] leading-none"
              style={{ fontFamily: 'var(--font-hand)', color: 'var(--color-polaroid-ink)' }}
            >
              wander
            </span>
          </div>
        </div>

        {/* Bottom rotation stem */}
        {!isViewer && (
          <div className="flex flex-col items-center">
            <span className="h-2.5 w-[1.5px]" style={{ backgroundColor: 'var(--color-selection)' }} />
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{
                backgroundColor: 'var(--color-paper)',
                border: '1.5px solid var(--color-selection)',
              }}
            />
          </div>
        )}

        {/* Touch pointer cue */}
        <span
          className="absolute -right-3 -bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full"
          style={{
            backgroundColor: 'var(--color-paper)',
            border: '1px solid var(--color-border)',
            color: 'var(--color-ink)',
            boxShadow: 'var(--shadow-chrome)',
          }}
        >
          <HandPointing size={12} weight="fill" />
        </span>
      </div>
    </div>
  );
}

function LayersScene() {
  return (
    <div className="flex h-full w-full items-center justify-center gap-4 px-3">
      {/* Overlapping collage stack */}
      <div className="relative h-[74px] w-[88px] shrink-0">
        <div
          className="absolute top-2 left-0 h-[50px] w-[42px] overflow-hidden rounded-[3px]"
          style={{
            transform: 'rotate(-7deg)',
            boxShadow: 'var(--shadow-piece)',
            backgroundColor: 'var(--color-paper)',
          }}
        >
          <img
            src="/sample-assets/print-desk.jpg"
            alt=""
            width={42}
            height={50}
            draggable={false}
            className="h-full w-full object-cover"
          />
        </div>
        <div
          className="tour-layer-swap absolute top-3.5 left-6 flex h-[40px] w-[54px] items-center justify-center rounded-[3px]"
          style={{
            backgroundColor: 'var(--color-pastel-sage)',
            boxShadow: 'var(--shadow-piece)',
            border: '1px solid var(--color-border)',
            fontFamily: 'var(--font-hand)',
            color: 'var(--color-ink)',
            fontSize: '11px',
          }}
        >
          calm
        </div>
        <div
          className="absolute right-0 bottom-1.5 rounded-sm px-2 py-0.5 text-[9px] font-bold"
          style={{
            transform: 'rotate(3deg)',
            backgroundColor: 'var(--color-pastel-lavender)',
            color: 'var(--color-ink)',
            boxShadow: 'var(--shadow-piece)',
          }}
        >
          2027
        </div>
      </div>

      {/* Mini Layers panel rows */}
      <div
        className="flex w-[144px] flex-col gap-1 rounded-xl p-1.5"
        style={{
          backgroundColor: 'var(--color-paper)',
          border: '1px solid var(--color-border)',
          boxShadow: 'var(--shadow-chrome)',
        }}
      >
        <div
          className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[10px] font-semibold"
          style={{
            backgroundColor: 'var(--color-pastel-sage)',
            color: 'var(--color-ink)',
          }}
        >
          <DotsSixVertical size={11} weight="bold" />
          <span className="flex-1 truncate">Calm note</span>
          <Eye size={10} weight="bold" />
        </div>
        <div
          className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[10px] font-medium"
          style={{ color: 'var(--color-ink-muted)' }}
        >
          <DotsSixVertical size={11} />
          <span className="flex-1 truncate">2027 label</span>
          <LockSimple size={10} />
        </div>
        <div
          className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[10px] font-medium"
          style={{ color: 'var(--color-ink-muted)' }}
        >
          <DotsSixVertical size={11} />
          <span className="flex-1 truncate">Desk print</span>
          <Eye size={10} />
        </div>
      </div>
    </div>
  );
}

function LayoutsScene() {
  return (
    <div className="flex h-full w-full items-center justify-center gap-2.5 px-3">
      {/* Blank */}
      <div
        className="tour-fan-in flex flex-col items-center gap-1"
        style={{
          ['--fan-rot' as string]: '-3deg',
          ['--fan-y' as string]: '2px',
          animationDelay: '0ms',
        }}
      >
        <div
          className="h-[52px] w-[60px] rounded-md"
          style={{
            backgroundColor: 'var(--color-paper)',
            backgroundImage: 'radial-gradient(var(--color-dot-grid) 0.8px, transparent 0.8px)',
            backgroundSize: '8px 8px',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-piece)',
          }}
        />
        <span className="text-[9px] font-semibold" style={{ color: 'var(--color-ink-muted)' }}>
          Blank
        </span>
      </div>

      {/* Yearly */}
      <div
        className="tour-fan-in flex flex-col items-center gap-1"
        style={{
          ['--fan-rot' as string]: '2deg',
          ['--fan-y' as string]: '-1px',
          animationDelay: '60ms',
        }}
      >
        <div
          className="flex h-[52px] w-[60px] flex-col items-center justify-center gap-1 rounded-md p-1.5"
          style={{
            backgroundColor: 'var(--color-paper)',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-piece)',
          }}
        >
          <span
            className="h-2 w-9 rounded-[2px]"
            style={{ backgroundColor: 'var(--color-pastel-butter)' }}
          />
          <div className="flex w-full items-center justify-center gap-1">
            <span
              className="h-5 w-4 rounded-[2px]"
              style={{ backgroundColor: 'var(--color-pastel-sage)' }}
            />
            <span
              className="h-5 w-5 rounded-[2px]"
              style={{ backgroundColor: 'var(--color-pastel-blush)' }}
            />
            <span
              className="h-4 w-3 rounded-[2px]"
              style={{ backgroundColor: 'var(--color-pastel-mist)' }}
            />
          </div>
        </div>
        <span className="text-[9px] font-semibold" style={{ color: 'var(--color-ink-muted)' }}>
          Yearly
        </span>
      </div>

      {/* Life areas (selected highlight) */}
      <div
        className="tour-fan-in flex flex-col items-center gap-1"
        style={{
          ['--fan-rot' as string]: '-1.5deg',
          ['--fan-y' as string]: '-2px',
          animationDelay: '120ms',
        }}
      >
        <div
          className="flex h-[52px] w-[60px] flex-wrap content-center items-center justify-center gap-1 rounded-md p-1.5"
          style={{
            backgroundColor: 'var(--color-paper)',
            border: '1.5px solid var(--color-selection)',
            boxShadow: 'var(--shadow-piece)',
          }}
        >
          <span className="h-3.5 w-6 rounded-[2px]" style={{ backgroundColor: 'var(--color-pastel-blush)' }} />
          <span className="h-3.5 w-6 rounded-[2px]" style={{ backgroundColor: 'var(--color-pastel-sage)' }} />
          <span className="h-3.5 w-4 rounded-[2px]" style={{ backgroundColor: 'var(--color-pastel-butter)' }} />
          <span className="h-3.5 w-4 rounded-[2px]" style={{ backgroundColor: 'var(--color-pastel-lavender)' }} />
          <span className="h-3.5 w-4 rounded-[2px]" style={{ backgroundColor: 'var(--color-pastel-mist)' }} />
        </div>
        <span className="flex items-center gap-0.5 text-[9px] font-bold" style={{ color: 'var(--color-ink)' }}>
          <Layout size={9} weight="bold" />
          Life
        </span>
      </div>

      {/* Quarterly */}
      <div
        className="tour-fan-in flex flex-col items-center gap-1"
        style={{
          ['--fan-rot' as string]: '3deg',
          ['--fan-y' as string]: '1px',
          animationDelay: '180ms',
        }}
      >
        <div
          className="grid h-[52px] w-[60px] grid-cols-2 gap-1 rounded-md p-1.5"
          style={{
            backgroundColor: 'var(--color-paper)',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-piece)',
          }}
        >
          <span className="rounded-[2px]" style={{ backgroundColor: 'var(--color-pastel-butter)' }} />
          <span className="rounded-[2px]" style={{ backgroundColor: 'var(--color-pastel-sage)' }} />
          <span className="rounded-[2px]" style={{ backgroundColor: 'var(--color-pastel-blush)' }} />
          <span className="rounded-[2px]" style={{ backgroundColor: 'var(--color-pastel-lavender)' }} />
        </div>
        <span className="text-[9px] font-semibold" style={{ color: 'var(--color-ink-muted)' }}>
          Quarterly
        </span>
      </div>
    </div>
  );
}

function SaveExportScene() {
  return (
    <div className="flex h-full w-full items-center justify-center gap-5 px-4">
      {/* Saved + History mini pills */}
      <div className="flex flex-col items-start gap-2">
        <div
          className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
          style={{
            backgroundColor: 'var(--color-paper)',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-chrome)',
            color: 'var(--color-ink)',
          }}
        >
          <CheckCircle size={13} weight="fill" style={{ color: 'var(--color-saved)' }} />
          <span>Saved</span>
        </div>
        <div
          className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
          style={{
            backgroundColor: 'var(--color-pastel-cream)',
            border: '1px solid var(--color-border)',
            color: 'var(--color-ink-muted)',
          }}
        >
          <ClockCounterClockwise size={11} weight="bold" />
          <span>History</span>
        </div>
      </div>

      {/* Mini PNG + Phone wallpaper preview */}
      <div className="relative flex items-end gap-2">
        <div
          className="flex h-[56px] w-[62px] flex-col items-center justify-center gap-1 rounded-lg p-1"
          style={{
            transform: 'rotate(-4deg)',
            backgroundColor: 'var(--color-paper)',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-piece)',
          }}
        >
          <img
            src="/sample-assets/poster-botanical.jpg"
            alt=""
            width={50}
            height={34}
            draggable={false}
            className="h-[34px] w-full rounded-[3px] object-cover"
          />
          <span className="text-[8px] font-bold tracking-wide" style={{ color: 'var(--color-ink-muted)' }}>
            PNG
          </span>
        </div>

        <div
          className="relative h-[74px] w-[42px] overflow-hidden rounded-[9px] p-[2px]"
          style={{
            transform: 'rotate(3deg)',
            backgroundColor: 'var(--color-ink)',
            boxShadow: 'var(--shadow-piece)',
          }}
        >
          <div className="relative h-full w-full overflow-hidden rounded-[7px]">
            <img
              src="/sample-assets/poster-coastal.jpg"
              alt=""
              width={38}
              height={70}
              draggable={false}
              className="h-full w-full object-cover"
            />
            <span
              className="absolute top-1.5 left-0 right-0 text-center text-[9px] font-bold tracking-tight"
              style={{
                color: 'var(--color-on-ink)',
                textShadow: '0 1px 3px rgba(46, 42, 38, 0.55)',
              }}
            >
              9:41
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TutorialStepVisual({ stepIndex, isViewer }: TutorialStepVisualProps) {
  return (
    <div
      key={stepIndex}
      aria-hidden="true"
      className="mb-3 h-[108px] w-full overflow-hidden rounded-xl"
      style={{
        backgroundColor: 'var(--color-canvas)',
        backgroundImage: 'radial-gradient(var(--color-dot-grid) 1.15px, transparent 1.15px)',
        backgroundSize: '16px 16px',
        border: '1px solid var(--color-border)',
      }}
    >
      {stepIndex === 0 && <PhotoScene />}
      {stepIndex === 1 && <NoteScene />}
      {stepIndex === 2 && <MoveResizeScene isViewer={isViewer} />}
      {stepIndex === 3 && <LayersScene />}
      {stepIndex === 4 && <LayoutsScene />}
      {stepIndex === 5 && <SaveExportScene />}
    </div>
  );
}
