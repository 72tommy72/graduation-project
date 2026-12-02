export const RESULTS = {
  anemia: { title: 'Signs of anemia detected', short: 'Signs of anemia', icon: 'error', text: 'text-[#B3261E]', pill: 'bg-[#FDECEA] text-[#B3261E]', bar: '#B3261E' },
  non_anemia: { title: 'No signs of anemia detected', short: 'No signs of anemia', icon: 'check_circle', text: 'text-[#1F7A4D]', pill: 'bg-[#E8F5EE] text-[#1F7A4D]', bar: '#1F7A4D' },
  inconclusive: { title: 'The result is inconclusive', short: 'Inconclusive', icon: 'warning', text: 'text-[#8B580D]', pill: 'bg-[#FEF3DC] text-[#8B580D]', bar: '#B7791F' },
};

export const ADVICE = {
  anemia: {
    meaning: 'The photo shows signs that can go with anemia. This is an estimate, not a diagnosis.',
    steps: ['Talk to a doctor and ask for a blood test (CBC).', 'Do not start iron or any treatment before a professional confirms it.'],
  },
  non_anemia: {
    meaning: 'The model did not find signs of anemia in this photo. It can still be wrong.',
    steps: ['If you feel tired, dizzy or short of breath, see a doctor anyway.', 'Scan again later to follow changes over time.'],
  },
  inconclusive: {
    meaning: 'The model could not give a reliable answer for this photo.',
    steps: ['Retake the photo in bright, soft light.', 'Pull the lower eyelid down further and keep the camera steady.'],
  },
};

/** Colours and badge texts used by the result screens (same look as the design). */
export const TONES = {
  non_anemia: { icon: 'check_circle', soft: 'bg-[#E8F5EE]', text: 'text-[#1F7A4D]', dot: 'bg-[#1F7A4D]', ring: '#1F7A4D', ringBg: '#E8F5EE', glow: 'bg-[#1F7A4D]/10', badge: 'No signs found', risk: 'Lower likelihood' },
  anemia: { icon: 'error', soft: 'bg-[#FDECEA]', text: 'text-[#B3261E]', dot: 'bg-[#B3261E]', ring: '#B3261E', ringBg: '#FDECEA', glow: 'bg-[#B3261E]/10', badge: 'Signs found', risk: 'Higher likelihood' },
  inconclusive: { icon: 'warning', soft: 'bg-[#FEF3DC]', text: 'text-[#8B580D]', dot: 'bg-[#B7791F]', ring: '#B7791F', ringBg: '#FEF3DC', glow: 'bg-[#B7791F]/10', badge: 'Not clear', risk: 'Unclear' },
};

Object.assign(TONES.non_anemia, { attention: 'Low concern', panel: 'bg-[#F4FBF7]', ringText: 'text-[#E8F5EE]' });
Object.assign(TONES.anemia, { attention: 'High Attention', panel: 'bg-[#FFF8F8]', ringText: 'text-[#FDECEA]' });
Object.assign(TONES.inconclusive, { attention: 'Needs a retake', panel: 'bg-[#FFFBF2]', ringText: 'text-[#FEF3DC]' });
