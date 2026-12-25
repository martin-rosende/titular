// Every style is plain data. Change any value in a plan, or add your own here.
// Sizes are a percentage of the short side of the frame. x and y are the centre, in percent; yWide is y on a landscape frame. Tracking and leading are in em.
(() => {
  const FONTS = {
    'Barlow Condensed': 'BarlowCondensed-SemiBold.ttf',
    'Bodoni Moda Italic': 'BodoniModa-Italic.ttf',
    'Bricolage Grotesque': 'BricolageGrotesque.ttf',
    Caprasimo: 'Caprasimo.ttf',
    'Cormorant Garamond': 'CormorantGaramond.ttf',
    'Cormorant Garamond Italic': 'CormorantGaramond-Italic.ttf',
    'Covered By Your Grace': 'CoveredByYourGrace.ttf',
    'DM Mono': 'DMMono-Medium.ttf',
    'DM Sans': 'DMSans.ttf',
    Fraunces: 'Fraunces.ttf',
    Gloock: 'Gloock.ttf',
    'Host Grotesk': 'HostGrotesk.ttf',
    'IBM Plex Mono': 'IBMPlexMono-Medium.ttf',
    'Instrument Serif': 'InstrumentSerif.ttf',
    'Instrument Serif Italic': 'InstrumentSerif-Italic.ttf',
    'Inter Tight': 'InterTight.ttf',
    Manrope: 'Manrope.ttf',
    Montserrat: 'Montserrat.ttf',
    'Newsreader Italic': 'Newsreader-Italic.ttf',
    Outfit: 'Outfit.ttf',
    'Pinyon Script': 'PinyonScript.ttf',
    'Pixelify Sans': 'PixelifySans.ttf',
    'Playfair Display Italic': 'PlayfairDisplay-Italic.ttf',
    'Space Grotesk': 'SpaceGrotesk.ttf',
    'Special Gothic Condensed': 'SpecialGothicCondensedOne.ttf',
    'Special Gothic Expanded': 'SpecialGothicExpandedOne.ttf',
    UnifrakturCook: 'UnifrakturCook.ttf',
  };

  const TITLE = {
    font: 'Inter Tight', weight: 600, size: 10, color: '#ffffff', case: 'none', tracking: -0.04, leading: 1, align: 'center', x: 50, y: 42, yWide: 50, width: 86, rotate: 0,
    shadow: 0, shade: 0, glow: 0, box: '', boxPad: 0.26, boxRadius: 0,
    fill: false, // each line grows to the full width
    echo: 0, // outlined copies above and below
    // The *marked* words: second font, size, colour, and a mark drawn behind or around them.
    font2: '', weight2: 400, scale2: 1, color2: '#ffffff', case2: 'same', tracking2: null, mark: 'none', markColor: '#e4ff45',
    enter: 'mask', exit: 'fade',
  };

  const TITLES = {
    editorial: {use: 'Essays, interviews, brand films', sample: 'What nobody\n*tells you*', font: 'Manrope', size: 13.5, color: '#f8f5ee', color2: '#f5e6a8', tracking: -0.045, leading: 0.98, font2: 'Instrument Serif Italic', scale2: 1.42, tracking2: -0.02, exit: 'mask'},
    runway: {use: 'Fashion, lookbooks, launches', sample: 'Three looks\n*one coat*', font: 'Barlow Condensed', size: 21, color: '#f1eee7', color2: '#ebc4cc', case: 'upper', tracking: -0.03, leading: 0.84, font2: 'Cormorant Garamond Italic', weight2: 500, scale2: 1.05, case2: 'lower', tracking2: -0.03, exit: 'mask'},
    marker: {use: 'Hooks, tips, tutorials', sample: 'Stop doing\n*this* now', font: 'Bricolage Grotesque', weight: 700, size: 14.5, color2: '#111111', tracking: -0.02, leading: 1.06, mark: 'marker', enter: 'rise'},
    soft: {use: 'Lifestyle, wellness, slow mornings', sample: 'an afternoon\n*in no hurry*', font: 'Outfit', weight: 500, size: 13, color: '#ecebf0', color2: '#d3c4f2', case: 'lower', tracking: -0.035, font2: 'Playfair Display Italic', weight2: 500, scale2: 1.16, tracking2: -0.03, glow: 0.55, enter: 'blur', exit: 'blur'},
    ticket: {use: 'Events, drops, numbered series', sample: 'Session *no. 04*\nTonight only', font: 'Space Grotesk', weight: 700, size: 13, color2: '#151515', case: 'upper', tracking: -0.035, leading: 1.04, font2: 'IBM Plex Mono', weight2: 500, scale2: 0.78, mark: 'label', enter: 'cut', exit: 'none'},
    studio: {use: 'How-to, process, agencies', sample: 'This is how\n*it is made*', font: 'Host Grotesk', weight: 700, size: 11, color: '#191919', color2: '#e8400f', box: '#fafaf8', align: 'left', tracking: -0.035, leading: 1.3, enter: 'cut', exit: 'mask'},
    supper: {use: 'Food, recipes, home', sample: 'Dinner for two\nin *ten minutes*', font: 'Fraunces', size: 13, color: '#fff1d6', color2: '#ff8a6b', leading: 1.04, font2: 'Covered By Your Grace', scale2: 1.2, tracking2: 0, mark: 'stroke', markColor: '#ff8a6b', enter: 'rise', tracking: -0.02},
    circled: {use: 'Commentary, reactions, lessons', sample: 'this one\n*changes everything*', size: 13, case: 'lower', tracking: -0.035, leading: 1.12, mark: 'circle', markColor: '#ff5a36', enter: 'words'},
    gallery: {use: 'Art, design, architecture', sample: 'notes on\n*colour*', font: 'DM Sans', weight: 500, size: 13, color: '#f6f2eb', color2: '#bbd3f5', case: 'lower', tracking: -0.035, leading: 1.02, font2: 'Bodoni Moda Italic', weight2: 500, scale2: 1.3, tracking2: -0.03, mark: 'underline', markColor: '#bbd3f5', enter: 'blur'},
    block: {use: 'Sport, tech, strong statements', sample: 'Start\n*earlier*', font: 'Special Gothic Expanded', weight: 400, size: 14, color2: '#ff5a36', tracking: -0.03, leading: 0.98, exit: 'mask'},
    tall: {use: 'Documentary, trailers, posters', sample: 'Nobody talks\nabout *this*', font: 'Special Gothic Condensed', weight: 400, size: 27, color2: '#e4ff45', case: 'upper', tracking: -0.02, leading: 0.84, exit: 'mask'},
    poster: {use: 'Big openings, trailers, behind a person', sample: 'Run\ntoward\n*the noise*', font: 'Special Gothic Condensed', weight: 400, size: 20, color2: '#ff4b1f', case: 'upper', tracking: -0.015, leading: 0.8, fill: true, width: 90, exit: 'mask'},
    echo: {use: 'Music, sport, hype', sample: '*Louder*', font: 'Special Gothic Expanded', weight: 400, size: 15, color2: '#ffffff', case: 'upper', tracking: -0.02, leading: 0.9, echo: 2, enter: 'echo', exit: 'echo'},
    flex: {use: 'Music, launches, playful brands', sample: 'Turn it\n*all the way up*', font: 'Bricolage Grotesque', weight: 800, size: 17, color: '#ffffff', color2: '#9db4ff', tracking: -0.025, leading: 0.94, enter: 'flex', exit: 'flex'},
    sweet: {use: 'Bakeries, crafts, family', sample: 'My favourite\n*little corner*', font: 'Caprasimo', weight: 400, size: 15.5, color: '#ffe9c9', color2: '#ffb3c7', tracking: -0.015, leading: 0.98, enter: 'pop'},
    gothic: {use: 'Night, music, streetwear', sample: 'After dark\n*everything changes*', font: 'UnifrakturCook', weight: 700, size: 22, color: '#f2f0ea', color2: '#f2f0ea', tracking: -0.02, leading: 1, font2: 'Inter Tight', weight2: 600, scale2: 0.27, tracking2: -0.03, enter: 'blur'},
    pixel: {use: 'Games, dev tools, retro', sample: 'New level\n*unlocked*', font: 'Pixelify Sans', weight: 600, size: 14, color2: '#8dff9c', tracking: 0, enter: 'type', exit: 'none'},
    signature: {use: 'Weddings, letters, thank-yous', sample: 'With love,\n*Lucia*', font: 'Newsreader Italic', weight: 400, size: 10.5, color: '#f8f5ee', color2: '#f8f5ee', tracking: -0.02, leading: 1.25, font2: 'Pinyon Script', scale2: 2, tracking2: 0, enter: 'wipe'},
    nameplate: {use: 'Lower thirds: who is speaking', sample: 'Ana Ruiz\n*Architect, Madrid*', size: 6.4, x: 40, y: 58, yWide: 82, width: 68, align: 'left', tracking: -0.02, leading: 1.2, font2: 'Newsreader Italic', scale2: 0.82, exit: 'mask'},
    cinema: {use: 'Short films, travel, openings', sample: 'The last *summer*', font: 'Cormorant Garamond', weight: 500, size: 13, color: '#f8f5ee', color2: '#f8f5ee', tracking: -0.01, leading: 1.05, font2: 'Cormorant Garamond Italic', weight2: 500, enter: 'track', exit: 'blur'},
    chapter: {use: 'Sections of a longer video', sample: '*Part two*\nThe plan', font: 'Gloock', weight: 400, size: 18, color: '#f8f5ee', color2: '#f8f5ee', tracking: -0.02, leading: 1.1, font2: 'DM Mono', weight2: 500, scale2: 0.24, case2: 'upper', tracking2: 0.04, exit: 'mask'},
    clean: {use: 'When the picture should lead', sample: 'One clear\nidea', size: 10, tracking: -0.03, leading: 1.08, enter: 'fade'},
  };

  const CAPTION = {font: 'Inter Tight', weight: 800, size: 8, color: '#ffffff', color2: '#e4ff45', boxText: '#111111', y: 60, yWide: 84, words: 4, tracking: -0.02, outline: 0, shadow: 0.7, box: '', punctuation: true, enter: 'word'};

  const CAPTIONS = {
    spoken: {use: 'Default. The spoken word changes colour'},
    chip: {use: 'The spoken word sits in a coloured chip', enter: 'chip', font: 'Host Grotesk', weight: 700, size: 7.6, color2: '#ff5a36', boxText: '#ffffff', shadow: 0.6},
    single: {use: 'One big word at a time', enter: 'single', font: 'Special Gothic Expanded', weight: 400, size: 13.5, words: 1, y: 50, yWide: 50, punctuation: false},
    bubbly: {use: 'Soft and playful', enter: 'bounce', font: 'Caprasimo', weight: 400, size: 10, color: '#fff3df', color2: '#ffb3c7', words: 3, punctuation: false},
    plain: {use: 'Quiet subtitles', enter: 'none', weight: 600, size: 5.4, words: 7},
    film: {use: 'Cinema subtitles', enter: 'none', font: 'Cormorant Garamond', weight: 600, size: 6.8, shadow: 0.8, words: 8, tracking: 0},
    magazine: {use: 'Large serif, word by word', enter: 'appear', font: 'Instrument Serif', weight: 400, size: 12, shadow: 0.5, words: 5, punctuation: false},
    fill: {use: 'Karaoke: colour fills each word', enter: 'fill', font: 'Bricolage Grotesque', weight: 700, size: 8.4, shadow: 0.5, color: '#c9c9c9', color2: '#ffffff'},
    bar: {use: 'Readable over busy footage', weight: 600, size: 5.4, shadow: 0, box: '#000000cc', words: 6},
    paper: {use: 'Black on white', enter: 'none', font: 'Space Grotesk', weight: 700, size: 6.2, shadow: 0, color: '#111111', box: '#ffffff', words: 5},
    classic: {use: 'Yellow with an outline', font: 'Montserrat', weight: 800, color2: '#ffd400', outline: 0.12, shadow: 0.4},
    handmade: {use: 'Handwritten notes', enter: 'appear', font: 'Covered By Your Grace', weight: 400, size: 11.5, shadow: 0.6, words: 5, tracking: 0},
  };

  globalThis.TitularStyles = {FONTS, TITLE, TITLES, CAPTION, CAPTIONS};
})();
