import type { PersonFormInput } from '../types/profile';

/**
 * Curated historical biographies for the one-click admin archive seed.
 * Uses the museum-grade portraits saved locally in /src/assets/images/.
 * Triggered exclusively by an authenticated admin action inside /adminriad.
 */
export const SEED_PROFILES: Array<{ id: string; data: PersonFormInput }> = [
  {
    id: 'marie-curie',
    data: {
      fullName: 'Marie Curie',
      alternativeNames: ['Maria Salomea Skłodowska', 'Madame Curie'],
      nickname: 'Pioneer of Radioactivity',
      profilePhoto: '/src/assets/images/portrait_marie_curie_1797757164634.jpg',
      gallery: [
        {
          url: '/src/assets/images/portrait_marie_curie_1797757164634.jpg',
          caption: 'Archival studio portrait of Marie Curie.',
          attribution: 'FAMOUSVERSE Editorial Archive',
          license: 'Archival Plate',
        },
      ],
      birthDate: 'November 7, 1867',
      deathDate: 'July 4, 1934',
      birthplace: 'Warsaw, Poland',
      nationality: 'Polish–French',
      country: 'Poland',
      profession: 'Physicist & Chemist',
      shortBio:
        'Pioneering physicist and chemist who conducted foundational research on radioactivity and became the first person to win Nobel Prizes in two distinct scientific fields.',
      biography:
        'Marie Skłodowska Curie transformed modern physics and chemistry through meticulous experimental rigor. Working initially in a converted shed in Paris alongside her husband Pierre Curie, she isolated the radioactive elements polonium and radium from tons of pitchblende ore.\n\nHer discoveries unlocked the internal structure of the atom and catalyzed breakthroughs in nuclear physics and medical oncology. During World War I, she engineered mobile radiography units—nicknamed "petites Curies"—to bring X-ray diagnostics directly to frontline field hospitals.',
      earlyLife:
        'Born Maria Skłodowska in Warsaw, then under Russian partition, she excelled academically despite restrictions barring women from enrolling at the University of Warsaw. She studied clandestinely at the underground Flying University while working as a governess to fund her sister Bronisława’s medical studies in Paris.',
      education:
        'University of Paris (Sorbonne) — Degrees in Physics (1893) and Mathematics (1894); Doctorate in Physical Sciences (1903).',
      career:
        'Head of the Physics Laboratory at the Sorbonne, first female professor at the University of Paris, and founder of the Radium Institutes in Paris (1914) and Warsaw (1932).',
      achievements: [
        'Discovered and isolated the chemical elements polonium and radium',
        'Coined the scientific term "radioactivity" and formulated the theory that it is an atomic property',
        'First woman to win a Nobel Prize and the only person honored in two separate sciences (Physics and Chemistry)',
        'Developed mobile radiography vehicles used to treat over one million wounded soldiers in World War I',
      ],
      awards: [
        'Nobel Prize in Physics (1903, shared with Pierre Curie and Henri Becquerel)',
        'Davy Medal of the Royal Society (1903)',
        'Nobel Prize in Chemistry (1911)',
        'Matteucci Medal (1904) and Elliott Cresson Medal (1909)',
      ],
      family:
        'Married physicist Pierre Curie in 1895. Their elder daughter, Irène Joliot-Curie, also won the Nobel Prize in Chemistry (1935), while their younger daughter, Ève Curie, became an acclaimed writer and humanitarian.',
      famousQuotes: [
        {
          text: 'Nothing in life is to be feared, it is only to be understood. Now is the time to understand more, so that we may fear less.',
          context: 'Attributed reflection on scientific inquiry',
        },
        {
          text: 'Be less curious about people and more curious about ideas.',
          context: 'Often cited advice to young scholars',
        },
      ],
      timeline: [
        { year: '1867', title: 'Born in Warsaw', description: 'Raised in a family of dedicated educators.' },
        { year: '1891', title: 'Moved to Paris', description: 'Enrolled at the Sorbonne to study physics and mathematics.' },
        { year: '1898', title: 'Discovered Polonium & Radium', description: 'Published breakthrough findings with Pierre Curie.' },
        { year: '1903', title: 'First Nobel Prize', description: 'Awarded the Nobel Prize in Physics alongside Pierre Curie and Henri Becquerel.' },
        { year: '1911', title: 'Second Nobel Prize', description: 'Awarded the Nobel Prize in Chemistry for isolating pure radium.' },
        { year: '1914', title: 'Radium Institute Founded', description: 'Established the Paris institute dedicated to radiological research and medicine.' },
      ],
      references: [
        {
          title: 'Marie Curie — Nobel Prize Biographical Record',
          url: 'https://www.nobelprize.org/prizes/physics/1903/marie-curie/biographical/',
          source: 'NobelPrize.org',
          license: 'Reference Link',
        },
        {
          title: 'Marie Curie — Wikipedia',
          url: 'https://en.wikipedia.org/wiki/Marie_Curie',
          source: 'Wikipedia',
          license: 'CC BY-SA 4.0',
        },
      ],
      links: [
        { label: 'Nobel Prize Bio', url: 'https://www.nobelprize.org/prizes/physics/1903/marie-curie/biographical/' },
        { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Marie_Curie' },
      ],
      isFeatured: true,
      isPublished: true,
    },
  },
  {
    id: 'nikola-tesla',
    data: {
      fullName: 'Nikola Tesla',
      alternativeNames: ['Никола Тесла'],
      nickname: 'Master of Alternating Current',
      profilePhoto: '/src/assets/images/portrait_nikola_tesla_1797757164828.jpg',
      gallery: [
        {
          url: '/src/assets/images/portrait_nikola_tesla_1797757164828.jpg',
          caption: 'Studio portrait of Nikola Tesla.',
          attribution: 'FAMOUSVERSE Editorial Archive',
          license: 'Archival Plate',
        },
      ],
      birthDate: 'July 10, 1856',
      deathDate: 'January 7, 1943',
      birthplace: 'Smiljan, Austrian Empire (present-day Croatia)',
      nationality: 'Serbian–American',
      country: 'Serbia',
      profession: 'Electrical Engineer & Inventor',
      shortBio:
        'Visionary inventor and electrical engineer who designed the modern alternating current (AC) electricity supply system and pioneered wireless power experiments.',
      biography:
        'Nikola Tesla possessed an extraordinary capacity for mental visualization, designing intricate electrical machinery in full detail before constructing a single physical component. His alternating current induction motor and polyphase distribution system enabled electricity to travel across hundreds of miles, laying the backbone of the modern power grid.\n\nBeyond power transmission, Tesla conducted bold experiments with high-frequency currents, resonant transformers (the Tesla coil), radio control, and early X-ray imaging, holding roughly 300 patents worldwide across his career.',
      earlyLife:
        'Born during a summer lightning storm in the village of Smiljan, Tesla was the son of an Orthodox priest and an inventive mother who crafted household mechanical devices. He displayed remarkable memory and mathematical intuition from childhood.',
      education:
        'Austrian Polytechnic in Graz (electrical engineering coursework) and attended lectures at Charles-Ferdinand University in Prague.',
      career:
        'Worked at the Continental Edison Company in Paris before emigrating to New York in 1884. Partnered with George Westinghouse to power the 1893 World’s Columbian Exposition in Chicago and the Niagara Falls hydroelectric plant.',
      achievements: [
        'Invented the polyphase alternating current induction motor and transformer architecture',
        'Developed the Tesla coil resonant transformer still used in radio and educational physics',
        'Demonstrated one of the earliest radio-controlled boats at Madison Square Garden in 1898',
        'Championed the hydroelectric AC generating station at Niagara Falls',
      ],
      awards: [
        'Elliott Cresson Medal (1894)',
        'AIEE Edison Medal (1917)',
        'John Scott Medal (1934)',
        'SI unit of magnetic flux density ("tesla") named in his honor (1960)',
      ],
      family:
        'Son of Milutin Tesla and Đuka Mandić. He remained unmarried throughout his life, devoting his resources to independent laboratory research.',
      famousQuotes: [
        {
          text: 'The present is theirs; the future, for which I really worked, is mine.',
          context: 'Attributed remark on his long-horizon inventions',
        },
        {
          text: 'If you want to find the secrets of the universe, think in terms of energy, frequency and vibration.',
          context: 'Commonly attributed paraphrase of Tesla’s philosophy',
        },
      ],
      timeline: [
        { year: '1856', title: 'Born in Smiljan', description: 'Grew up curious about mathematics, poetry, and mechanics.' },
        { year: '1884', title: 'Arrived in New York', description: 'Emigrated to the United States to work in electrical engineering.' },
        { year: '1888', title: 'AC Motor Patents', description: 'Licensed foundational alternating current patents to George Westinghouse.' },
        { year: '1893', title: 'Chicago World’s Fair', description: 'Illuminated the Columbian Exposition with alternating current.' },
        { year: '1899', title: 'Colorado Springs Lab', description: 'Studied high-voltage resonance and wireless energy transmission.' },
        { year: '1917', title: 'Edison Medal Awarded', description: 'Recognized by the American Institute of Electrical Engineers.' },
      ],
      references: [
        {
          title: 'Nikola Tesla — Wikipedia',
          url: 'https://en.wikipedia.org/wiki/Nikola_Tesla',
          source: 'Wikipedia',
          license: 'CC BY-SA 4.0',
        },
        {
          title: 'Nikola Tesla — Encyclopaedia Britannica',
          url: 'https://www.britannica.com/biography/Nikola-Tesla',
          source: 'Britannica',
          license: 'Reference Link',
        },
      ],
      links: [
        { label: 'Britannica', url: 'https://www.britannica.com/biography/Nikola-Tesla' },
        { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Nikola_Tesla' },
      ],
      isFeatured: true,
      isPublished: true,
    },
  },
  {
    id: 'ada-lovelace',
    data: {
      fullName: 'Ada Lovelace',
      alternativeNames: ['Augusta Ada King, Countess of Lovelace', 'Ada Byron'],
      nickname: 'Enchantress of Number',
      profilePhoto: '/src/assets/images/portrait_ada_lovelace_1797757164855.jpg',
      gallery: [
        {
          url: '/src/assets/images/portrait_ada_lovelace_1797757164855.jpg',
          caption: 'Fine-art portrait inspired by Victorian portraiture of Ada Lovelace.',
          attribution: 'FAMOUSVERSE Editorial Archive',
          license: 'Archival Plate',
        },
      ],
      birthDate: 'December 10, 1815',
      deathDate: 'November 27, 1852',
      birthplace: 'London, United Kingdom',
      nationality: 'British',
      country: 'United Kingdom',
      profession: 'Mathematician & Computing Pioneer',
      shortBio:
        'English mathematician celebrated for writing the first published algorithm intended for a general-purpose mechanical computer—Charles Babbage’s Analytical Engine.',
      biography:
        'Ada Lovelace bridged rigorous mathematical analysis and poetic imagination a century before electronic computers existed. In 1843, while translating Luigi Menabrea’s paper on Charles Babbage’s proposed Analytical Engine, she appended extensive commentary known as "Notes A through G."\n\nNote G contained a step-by-step algorithm to compute Bernoulli numbers, widely recognized as the first computer program. Even more remarkably, Lovelace articulated that a computing machine could manipulate arbitrary symbols—not just numbers—foreseeing software, music synthesis, and modern computing.',
      earlyLife:
        'The only legitimate child of poet Lord Byron and mathematician Anne Isabella Milbanke, Ada was rigorously tutored in mathematics and logic from an early age by scholars including Mary Somerville and Augustus De Morgan.',
      education:
        'Privately tutored in mathematics, astronomy, and languages by Mary Somerville, William King, and Augustus De Morgan at the University of London.',
      career:
        'Collaborated intellectually with Charles Babbage on the conceptual design of the Analytical Engine and published her landmark 1843 translation and Notes in Taylor’s Scientific Memoirs.',
      achievements: [
        'Authored the first published algorithm designed for machine execution (Bernoulli numbers)',
        'Conceptualized general-purpose computing beyond pure numerical calculation',
        'Introduced key ideas resembling loops, subroutines, and symbolic manipulation',
      ],
      awards: [
        'Programming language "Ada" named in her honor by the U.S. Department of Defense (1980)',
        'British Computer Society Lovelace Medal established in her name (1998)',
      ],
      family:
        'Married William King, later Earl of Lovelace, in 1835. They had three children: Byron, Anne Isabella (Annabel), and Ralph Gordon.',
      famousQuotes: [
        {
          text: 'The Analytical Engine weaves algebraical patterns just as the Jacquard-loom weaves flowers and leaves.',
          context: 'Note A, Sketch of the Analytical Engine (1843)',
        },
        {
          text: 'That brain of mine is something more than merely mortal; as time will show.',
          context: 'Letter to her mother, Lady Byron (1843)',
        },
      ],
      timeline: [
        { year: '1815', title: 'Born in London', description: 'Daughter of Lord Byron and Lady Anne Isabella Milbanke.' },
        { year: '1833', title: 'Met Charles Babbage', description: 'Viewed the Difference Engine prototype at age 17.' },
        { year: '1843', title: 'Published Notes A–G', description: 'Included the first algorithm intended for a general-purpose computer.' },
        { year: '1852', title: 'Legacy Remembered', description: 'Died at age 36; her notes gained global renown a century later.' },
      ],
      references: [
        {
          title: 'Ada Lovelace — Wikipedia',
          url: 'https://en.wikipedia.org/wiki/Ada_Lovelace',
          source: 'Wikipedia',
          license: 'CC BY-SA 4.0',
        },
      ],
      links: [
        { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Ada_Lovelace' },
      ],
      isFeatured: true,
      isPublished: true,
    },
  },
  {
    id: 'albert-einstein',
    data: {
      fullName: 'Albert Einstein',
      alternativeNames: [],
      nickname: 'Architect of Relativity',
      profilePhoto: '/src/assets/images/portrait_albert_einstein_1797757166633.jpg',
      gallery: [
        {
          url: '/src/assets/images/portrait_albert_einstein_1797757166633.jpg',
          caption: 'Monochrome archival portrait of Albert Einstein.',
          attribution: 'FAMOUSVERSE Editorial Archive',
          license: 'Archival Plate',
        },
      ],
      birthDate: 'March 14, 1879',
      deathDate: 'April 18, 1955',
      birthplace: 'Ulm, German Empire',
      nationality: 'German–Swiss–American',
      country: 'Germany',
      profession: 'Theoretical Physicist',
      shortBio:
        'Theoretical physicist who developed the special and general theories of relativity, reshaping humanity’s understanding of space, time, gravity, and energy.',
      biography:
        'During his "miracle year" of 1905 while working as a patent examiner in Bern, Albert Einstein published four revolutionary papers covering the photoelectric effect, Brownian motion, special relativity, and mass–energy equivalence (E = mc²).\n\nA decade later, he completed his general theory of relativity, describing gravity not as a conventional force but as the curvature of spacetime caused by mass and energy. Its predictions—from gravitational lensing to black holes and GPS satellite time dilation—remain cornerstones of modern astrophysics.',
      earlyLife:
        'Born in Ulm and raised in Munich, Einstein was captivated as a child by the invisible force guiding a pocket compass. He completed his secondary schooling in Aarau, Switzerland.',
      education:
        'Swiss Federal Polytechnic (ETH Zurich), teaching diploma in Mathematics and Physics (1900); PhD, University of Zurich (1905).',
      career:
        'Technical expert at the Swiss Patent Office in Bern; professor in Zurich, Prague, and Berlin; resident scholar at the Institute for Advanced Study in Princeton from 1933 until 1955.',
      achievements: [
        'Formulated the Special (1905) and General (1915) Theories of Relativity',
        'Explained the photoelectric effect, advancing early quantum theory',
        'Derived mass–energy equivalence, E = mc²',
        'Provided theoretical proof of atomic existence via Brownian motion analysis',
      ],
      awards: [
        'Nobel Prize in Physics (1921)',
        'Copley Medal of the Royal Society (1925)',
        'Max Planck Medal (1929)',
        'Time Person of the Century (1999)',
      ],
      family:
        'Married Mileva Marić (1903–1919), with whom he had three children, and later married his cousin Elsa Löwenthal in 1919.',
      famousQuotes: [
        {
          text: 'Imagination is more important than knowledge. Knowledge is limited. Imagination encircles the world.',
          context: 'Interview, The Saturday Evening Post (1929)',
        },
        {
          text: 'The important thing is not to stop questioning. Curiosity has its own reason for existence.',
          context: 'Interview, Life Magazine (1955)',
        },
      ],
      timeline: [
        { year: '1879', title: 'Born in Ulm', description: 'Raised primarily in Munich, Germany.' },
        { year: '1905', title: 'Annus Mirabilis', description: 'Published four foundational physics papers while in Bern.' },
        { year: '1915', title: 'General Relativity', description: 'Presented field equations describing spacetime curvature.' },
        { year: '1921', title: 'Nobel Prize in Physics', description: 'Honored for explaining the photoelectric effect.' },
        { year: '1933', title: 'Moved to Princeton', description: 'Joined the Institute for Advanced Study in the United States.' },
      ],
      references: [
        {
          title: 'Albert Einstein — Nobel Prize Biographical Record',
          url: 'https://www.nobelprize.org/prizes/physics/1921/einstein/biographical/',
          source: 'NobelPrize.org',
          license: 'Reference Link',
        },
        {
          title: 'Albert Einstein — Wikipedia',
          url: 'https://en.wikipedia.org/wiki/Albert_Einstein',
          source: 'Wikipedia',
          license: 'CC BY-SA 4.0',
        },
      ],
      links: [
        { label: 'Nobel Prize Bio', url: 'https://www.nobelprize.org/prizes/physics/1921/einstein/biographical/' },
        { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Albert_Einstein' },
      ],
      isFeatured: true,
      isPublished: true,
    },
  },
  {
    id: 'leonardo-da-vinci',
    data: {
      fullName: 'Leonardo da Vinci',
      alternativeNames: ['Leonardo di ser Piero da Vinci'],
      nickname: 'Renaissance Polymath',
      profilePhoto: '/src/assets/images/portrait_leonardo_davinci_1797757167011.jpg',
      gallery: [
        {
          url: '/src/assets/images/portrait_leonardo_davinci_1797757167011.jpg',
          caption: 'Fine-art portrait inspired by Renaissance portrayals of Leonardo da Vinci.',
          attribution: 'FAMOUSVERSE Editorial Archive',
          license: 'Archival Plate',
        },
      ],
      birthDate: 'April 15, 1452',
      deathDate: 'May 2, 1519',
      birthplace: 'Anchiano, near Vinci, Republic of Florence',
      nationality: 'Italian',
      country: 'Italy',
      profession: 'Polymath, Painter & Engineer',
      shortBio:
        'Italian High Renaissance polymath whose notebooks and masterpieces united painting, anatomy, optics, architecture, hydraulics, and visionary mechanical engineering.',
      biography:
        'Leonardo da Vinci exemplified relentless curiosity across art and empirical science. In his studio, painting was a rigorous investigation of light, perspective, geology, and human anatomy. Works such as the Mona Lisa and The Last Supper redefined visual composition with psychological depth and atmospheric subtlety.\n\nAcross thousands of surviving mirror-written notebook pages, he sketched flying machines, anatomical cross-sections based on direct dissection, canal lock systems, bridges, and solar-reflection studies centuries ahead of his era.',
      earlyLife:
        'Born in the Tuscan hill town of Vinci to notary Piero da Vinci and Caterina, he spent his formative years exploring the surrounding countryside before apprenticing in Florence.',
      education:
        'Apprenticed in the prestigious Florentine workshop of Andrea del Verrocchio (c. 1466–1476), mastering draftsmanship, painting, metallurgy, and sculpture.',
      career:
        'Served courts and patrons across Florence, Milan, Rome, and Amboise, France, where he spent his final years at Clos Lucé as premier painter and engineer to King Francis I.',
      achievements: [
        'Painted the Mona Lisa and The Last Supper, icons of Western art history',
        'Authored detailed anatomical studies illuminating muscles, heart valves, and fetal development',
        'Conceptualized aerial screws, parachutes, hydraulic machines, and self-supporting bridges',
      ],
      awards: [
        'Appointed Premier Painter and Engineer and Architect to the King of France (1516)',
      ],
      family:
        'Raised in the household of his father Ser Piero da Vinci alongside his paternal grandparents and uncle Francesco.',
      famousQuotes: [
        {
          text: 'Learning never exhausts the mind.',
          context: 'Attributed maxim reflecting his lifelong notebooks',
        },
        {
          text: 'Simplicity is the ultimate sophistication.',
          context: 'Widely attributed aesthetic principle',
        },
      ],
      timeline: [
        { year: '1452', title: 'Born near Vinci', description: 'Grew up in Tuscany observing rivers, birds, and geology.' },
        { year: '1466', title: 'Verrocchio Workshop', description: 'Trained in Florence in painting, sculpture, and engineering.' },
        { year: '1495', title: 'The Last Supper', description: 'Began painting the monumental mural in Milan.' },
        { year: '1503', title: 'Mona Lisa Begun', description: 'Started refining the portrait he carried throughout his later life.' },
        { year: '1516', title: 'Clos Lucé, France', description: 'Joined the court of King Francis I in Amboise.' },
      ],
      references: [
        {
          title: 'Leonardo da Vinci — Wikipedia',
          url: 'https://en.wikipedia.org/wiki/Leonardo_da_Vinci',
          source: 'Wikipedia',
          license: 'CC BY-SA 4.0',
        },
        {
          title: 'Leonardo da Vinci — Encyclopaedia Britannica',
          url: 'https://www.britannica.com/biography/Leonardo-da-Vinci',
          source: 'Britannica',
          license: 'Reference Link',
        },
      ],
      links: [
        { label: 'Britannica', url: 'https://www.britannica.com/biography/Leonardo-da-Vinci' },
        { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Leonardo_da_Vinci' },
      ],
      isFeatured: true,
      isPublished: true,
    },
  },
];
