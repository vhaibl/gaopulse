// Calculate WCAG contrast ratio for comment highlights

function hexToRgb(hex) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : null;
}

function getLuminance(r, g, b) {
  const [rs, gs, bs] = [r, g, b].map(c => {
    c = c / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function getContrastRatio(color1, color2) {
  const lum1 = getLuminance(color1.r, color1.g, color1.b);
  const lum2 = getLuminance(color2.r, color2.g, color2.b);
  const lighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);
  return (lighter + 0.05) / (darker + 0.05);
}

function parseRgba(rgba) {
  const match = rgba.match(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([0-9.]+)\)/);
  if (!match) return null;
  return {
    r: parseInt(match[1]),
    g: parseInt(match[2]),
    b: parseInt(match[3]),
    a: parseFloat(match[4])
  };
}

function blendWithBackground(fg, bg, alpha) {
  return {
    r: Math.round(fg.r * alpha + bg.r * (1 - alpha)),
    g: Math.round(fg.g * alpha + bg.g * (1 - alpha)),
    b: Math.round(fg.b * alpha + bg.b * (1 - alpha))
  };
}

// Comment colors from commentColors.ts
const COMMENT_COLORS = [
  { bg: 'rgba(59, 130, 246, 0.25)', solid: '#3b82f6', name: 'blue' },
  { bg: 'rgba(251, 191, 36, 0.25)', solid: '#fbbf24', name: 'yellow' },
  { bg: 'rgba(239, 68, 68, 0.25)', solid: '#ef4444', name: 'red' },
  { bg: 'rgba(34, 197, 94, 0.25)', solid: '#22c55e', name: 'green' },
  { bg: 'rgba(168, 85, 247, 0.25)', solid: '#a855f7', name: 'purple' },
  { bg: 'rgba(236, 72, 153, 0.25)', solid: '#ec4899', name: 'pink' },
  { bg: 'rgba(14, 165, 233, 0.25)', solid: '#0ea5e9', name: 'sky' },
  { bg: 'rgba(249, 115, 22, 0.25)', solid: '#f97316', name: 'orange' },
];

// Backgrounds from globals.css
const BACKGROUNDS = {
  light: { r: 255, g: 255, b: 255 }, // --surface: #FFFFFF
  dark: { r: 16, g: 30, b: 26 },      // --surface: #101E1A
};

// Text colors
const TEXT_COLORS = {
  light: { r: 27, g: 35, b: 31 },      // --text-primary: #1B231F
  dark: { r: 234, g: 242, b: 238 },    // --text-primary: #EAF2EE
};

console.log('=== WCAG Contrast Ratio Analysis ===\n');

for (const theme of ['light', 'dark']) {
  const bg = BACKGROUNDS[theme];
  const text = TEXT_COLORS[theme];

  console.log(`\n${theme.toUpperCase()} THEME:`);
  console.log(`Background: rgb(${bg.r}, ${bg.g}, ${bg.b})`);
  console.log(`Text: rgb(${text.r}, ${text.g}, ${text.b})`);
  console.log(`Base text contrast: ${getContrastRatio(text, bg).toFixed(2)}:1\n`);

  for (const color of COMMENT_COLORS) {
    const rgba = parseRgba(color.bg);
    const blended = blendWithBackground(rgba, bg, rgba.a);
    const contrast = getContrastRatio(text, blended);
    const hoveredRgba = parseRgba(color.bg.replace('0.25', '0.45'));
    const hoveredBlended = blendWithBackground(hoveredRgba, bg, hoveredRgba.a);
    const hoveredContrast = getContrastRatio(text, hoveredBlended);

    const pass = contrast >= 4.5 ? '✓' : '✗';
    const hoveredPass = hoveredContrast >= 4.5 ? '✓' : '✗';

    console.log(`${color.name.padEnd(8)} | Normal: ${contrast.toFixed(2)}:1 ${pass} | Hovered: ${hoveredContrast.toFixed(2)}:1 ${hoveredPass}`);
  }
}

// Test overlapping highlights (worst case: 2-3 layers)
console.log('\n\n=== OVERLAPPING HIGHLIGHTS (Worst Case) ===\n');

function blendMultipleLayers(colors, bg) {
  let result = bg;
  for (const rgba of colors) {
    result = blendWithBackground(rgba, result, rgba.a);
  }
  return result;
}

for (const theme of ['light', 'dark']) {
  const bg = BACKGROUNDS[theme];
  const text = TEXT_COLORS[theme];

  console.log(`\n${theme.toUpperCase()} THEME (2 layers):`);

  // Test worst case: blue + yellow (light colors)
  const blue = parseRgba(COMMENT_COLORS[0].bg);
  const yellow = parseRgba(COMMENT_COLORS[1].bg);
  const blended2 = blendMultipleLayers([blue, yellow], bg);
  const contrast2 = getContrastRatio(text, blended2);
  console.log(`blue + yellow: ${contrast2.toFixed(2)}:1 ${contrast2 >= 4.5 ? '✓' : '✗'}`);

  console.log(`\n${theme.toUpperCase()} THEME (3 layers):`);
  const red = parseRgba(COMMENT_COLORS[2].bg);
  const blended3 = blendMultipleLayers([blue, yellow, red], bg);
  const contrast3 = getContrastRatio(text, blended3);
  console.log(`blue + yellow + red: ${contrast3.toFixed(2)}:1 ${contrast3 >= 4.5 ? '✓' : '✗'}`);
}

console.log('\n\n=== WCAG 2.1 AA Requirements ===');
console.log('Normal text: 4.5:1');
console.log('Large text (18pt+): 3:1');
console.log('✓ = PASS, ✗ = FAIL\n');
