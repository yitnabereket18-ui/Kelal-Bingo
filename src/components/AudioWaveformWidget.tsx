import React, { useEffect, useState } from 'react';
import { AudioActivityState, getAudioActivitySnapshot, subscribeAudioActivity } from '../utils/audioEngine';

interface AudioWaveformWidgetProps {
  onClick: () => void;
  isDark: boolean;
  soundEnabled: boolean;
  ambienceActive: boolean;
}

const BARS = [
  { delay: '0s', durationVoice: '0.52s', durationAmb: '1.55s', idleScale: 0.25 },
  { delay: '0.12s', durationVoice: '0.44s', durationAmb: '1.85s', idleScale: 0.34 },
  { delay: '0.06s', durationVoice: '0.62s', durationAmb: '1.4s', idleScale: 0.28 },
  { delay: '0.19s', durationVoice: '0.48s', durationAmb: '1.75s', idleScale: 0.34 },
  { delay: '0.09s', durationVoice: '0.56s', durationAmb: '1.6s', idleScale: 0.22 },
];

export const AudioWaveformWidget: React.FC<AudioWaveformWidgetProps> = ({
  onClick,
  isDark,
  soundEnabled,
  ambienceActive,
}) => {
  const [activity, setActivity] = useState<AudioActivityState>(() => getAudioActivitySnapshot());

  useEffect(() => {
    return subscribeAudioActivity(setActivity);
  }, []);

  const isVoiceLive = soundEnabled && activity.voiceActive;
  const isAmbLive = ambienceActive && activity.ambienceActive;

  const title = isVoiceLive
    ? 'Voice callout playing — click to open Audio Studio'
    : isAmbLive
      ? 'Hall ambience playing — click to open Audio Studio'
      : soundEnabled
        ? 'Audio visualizer idle — click to open Audio Studio'
        : 'Sound muted — click to open Audio Studio';

  const containerClass = isVoiceLive
    ? isDark
      ? 'border-emerald-400/45 bg-emerald-500/15'
      : 'border-emerald-500/45 bg-emerald-50'
    : isAmbLive
      ? isDark
        ? 'border-sky-400/40 bg-sky-500/15'
        : 'border-sky-500/40 bg-sky-50'
      : isDark
        ? 'border-white/10 bg-white/6 hover:bg-white/14'
        : 'border-slate-200 bg-slate-100 hover:bg-slate-200';

  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`inline-flex h-[22px] items-end gap-[2.5px] rounded-md border px-2 py-[4px] transition cursor-pointer ${containerClass}`}
    >
      {BARS.map((bar, idx) => {
        const animClass = isVoiceLive
          ? 'eq-bar-voice'
          : isAmbLive
            ? 'eq-bar-ambience'
            : '';
        const barColor = isVoiceLive
          ? idx % 2 === 0
            ? 'bg-emerald-500 dark:bg-emerald-400'
            : 'bg-amber-500 dark:bg-amber-400'
          : isAmbLive
            ? 'bg-sky-500 dark:bg-sky-400'
            : soundEnabled
              ? isDark
                ? 'bg-slate-400/70'
                : 'bg-slate-500/65'
              : 'bg-red-400/60';

        return (
          <span
            key={idx}
            className={`w-[2.5px] h-full rounded-full ${barColor} ${animClass}`}
            style={{
              animationDelay: bar.delay,
              animationDuration: isVoiceLive
                ? bar.durationVoice
                : isAmbLive
                  ? bar.durationAmb
                  : undefined,
              transform: !isVoiceLive && !isAmbLive ? `scaleY(${bar.idleScale})` : undefined,
            }}
          />
        );
      })}
    </button>
  );
};
