/* What the site says: photos, projects, quotes and the resume. Edit it here. */
const photos = {
  portrait: 'Tony holding a lobster on a boat off the coast',
  party: 'Tony in a Snoopy sweatshirt throwing shakas',
  camera: 'A blurry close-up selfie of Tony on a camera screen',
  jellyfish: 'Tony looking up at jellyfish in a blue-lit tank',
  coast: 'Tony and a friend on coastal rocks above the ocean',
  waterfall: 'Tony on a forest trail in front of a waterfall',
  bull: 'Tony next to the Charging Bull statue in New York',
  museum: 'Tony copying the pose of the statue behind him',
  bruin: 'Tony leaning on the UCLA Bruin statue with a Future Bruin sign',
  'times-square': 'Tony in Times Square at night',
  fountain: 'Tony in front of a fountain pool under a clear blue sky',
  piano: 'Two people at a piano posed like the painting circled on the wall',
  archway: 'Tony in front of a stone building with an arched doorway',
  formal: 'Tony in a navy suit with a yellow boutonniere',
  pond: 'Tony walking beside a still pond and an arcade of arches',
};

/* The home page collage, in order: [photo, crop]. Photos are dealt out to however many columns
   fit, so none repeats until a column has scrolled through all of its own. */
const collage = [
  ['jellyfish', '4/5'], ['portrait', '4/5'], ['bull', '3/4'], ['coast', '1/1'], ['party', '4/5'],
  ['museum', '3/4'], ['bruin', '13/10'], ['times-square', '4/5'], ['camera', '1/1'], ['fountain', '4/5'],
  ['piano', '3/4'], ['waterfall', '4/5'], ['archway', '4/5'], ['formal', '12/25'], ['pond', '4/5'],
];

const projects = [
  { id: 'ftc', img: 'robot', name: 'FTC robotics team lead', kind: 'Robotics, 2023–2026',
    alt: 'Competition robot with a lift assembly and goBILDA framing',
    points: ['Sole club leader: recruiting, team organization, fundraising, and direction of design, build, programming, and competition.',
      'Modeled the complete robot chassis from scratch in Fusion 360 using goBILDA components, adding a formal CAD phase the team had never had before.',
      'Closed the equipment funding gap with a crowdfunding push and a team bake sale.', 'Wrote robot control code in Java.'],
    specs: [['Recruiting', '~80 of 600 students'], ['Raised', '~$600'], ['Years leading', '3']] },
  { id: 'telescope', img: 'telescope', pos: '50% 70%', name: 'Automated tracking telescope', kind: 'Optics, 2025–2026',
    alt: 'Telescope on a 3D-printed mount, outdoors at night',
    points: ['Locates and tracks deep-sky objects using two stepper motors on independent axes.',
      'Camera attachment for long-exposure astrophotography, plus swappable eyepieces for variable magnification.',
      'Shutter system for brightness control, targeting enough resolution to make out Jovian bands and Saturn’s rings.'],
    specs: [['Target magnification', '200×'], ['Actuation', '2× stepper']], demo: 'https://youtu.be/xhbwFlvtT5A' },
  { id: 'electric-vehicle', img: 'electric-vehicle', pos: '50% 42%', name: 'Competition electric vehicle', kind: 'Vehicles, 2024–2025',
    alt: 'Science Olympiad electric vehicle with an Arduino and breadboard trigger',
    points: ['Science Olympiad event: build a vehicle propelled solely by electrical energy that runs down a track as fast as possible and stops as close as it can to a target point.',
      'Scoring adds a time penalty to a distance penalty and the lowest score wins, so speed and stopping accuracy trade directly against each other.',
      'The target distance is anywhere from 7 to 10 m and isn’t announced until after impound, so the vehicle has to be recalibrated to an unknown distance on the spot, then run twice inside an 8-minute window.',
      'Built around an Arduino-controlled drivetrain on a 3D-printed chassis, with braking triggered in software so a new target distance could be entered between runs.'],
    specs: [['Target distance', '7–10 m, announced at event'], ['Event time', '8 min, 2 runs']],
    demo: 'https://drive.google.com/file/d/1RtUrmI0YmZCQCtqMsQpOHI7k_l0MRiXb/view?usp=sharing' },
  { id: 'rc-car', img: 'rc-car', pos: '50% 72%', name: 'Custom RC race car', kind: 'Vehicles, 2024–2025',
    alt: '3D-printed remote-controlled race car beside its transmitter',
    points: ['3D-printed chassis with a dual-motor drivetrain and independent electronic speed controllers.',
      'Ackermann steering geometry so the inner and outer wheels track at different optimal angles, which tightens the turning radius and keeps the tires from scrubbing in corners.',
      '15° caster angle for self-aligning torque and straight-line stability at speed.',
      'Printed structural parts combined with sourced rod ends for the load-bearing linkages.'],
    specs: [['Power', '5200 mAh / 11.1 V'], ['Drive', 'Dual motor, 2× ESC']], demo: 'https://youtube.com/shorts/yLrg4YMiRGs' },
];

const quotes = [
  'You are a mosaic of everyone you’ve ever loved.',
  'The derivative of one’s action defines the trajectory of one’s life.',
  'Tomorrow will be a better tomorrow if we suffer today.',
  'How lucky we are to have something that makes saying goodbye so hard.',
  'There must be an opposite to suicide, where someone suddenly and radically decides to start living, and rescues their life from meaninglessness. The way of victory: never forget you’re born to win.',
  'There is nothing I hate more than the deformation and muzzling of the individual voice. … Let not yourself be stifled.',
];

/* From the resume PDF: [heading, [[title, dates, points]]] */
const resume = [
  ['Education', [
    ['University of California, Los Angeles', 'Expected Jun. 2030', ['B.S., Electrical Engineering']],
    ['Shady Side Academy, Pittsburgh, PA', 'Sep. 2022 – Jun. 2026', [
      'GPA 3.96/4.00. National Merit Finalist (Pennsylvania). ACT 36 composite; SAT 1560.',
      'AP Calculus BC (5), AP Computer Science A (5), AP Physics C: Mechanics (4), AP Physics C: E&M (4); coursework in linear algebra, differential equations, multivariable calculus, and calculus-based physics.']]]],
  ['Experience', [
    ['NASA, Embedded Systems Engineering Intern', 'Summer 2025', [
      'Developed an autonomous mapping and placement pipeline in ROS2 on a rover platform.',
      'Built a LIDAR detection system to map an unknown area and generate a spatial model.',
      'Applied OpenCV and AprilTag detection to identify and place areas within the newly mapped space.']]]],
  ['Engineering projects', [
    ['Automated Tracking Telescope', 'Jan. – Jun. 2025', [
      'Locates and tracks deep-sky objects using two stepper motors on independent axes.',
      'Camera attachment for long-exposure astrophotography, plus swappable eyepieces for variable magnification.',
      'Shutter system for brightness control; target magnification 200×, enough to resolve Jovian bands and Saturn’s rings.']],
    ['Custom Remote-Controlled Race Car', 'Oct. 2024 – Jan. 2025', [
      '3D-printed chassis with a dual-motor drivetrain, independent electronic speed controllers, and a shared 5200 mAh 11.1 V LiPo pack.',
      'Ackermann steering geometry so the inner and outer wheels track at different optimal angles, tightening the turning radius and keeping the tires from scrubbing in corners.',
      '15° caster angle to generate self-aligning torque, improving straight-line stability at speed and steering return after turns.']],
    ['Electric Vehicle', 'Oct. 2024 – Apr. 2025', [
      'Science Olympiad event: Arduino-controlled vehicle that runs a track as fast as possible and stops at a target point, scored on combined time and stopping distance. The 7–10 m target distance is announced only after impound, so the vehicle had to be recalibrated to an unknown distance and run twice inside an 8-minute window.']]]],
  ['Extracurriculars', [
    ['Captain, Robotics Club, Shady Side Academy', 'Oct. 2024 – Jun. 2026', [
      'FIRST Tech Challenge: recruited, organized the team, led fundraising, and directed design, build, programming, and competition.',
      'Modeled the complete robot chassis from scratch in Fusion 360 using goBILDA components, adding a formal CAD phase the team had never had before, and wrote the control code in Java.']],
    ['Computer Science Departmental Associate, Shady Side Academy', 'Oct. 2024 – Jun. 2026', [
      'One of five students selected to represent the CS department at school events, tutor peers, and promote computer science programs.']],
    ['Writing Center English Tutor, Shady Side Academy', 'Jan. 2025 – Jun. 2026', [
      'Admitted to the Theory and Process of Writing course and selected to serve as a writing center scribe.']],
    ['Science Olympiad, Shady Side Academy', 'Oct. 2024 – Jun. 2026', ['Competed in Electric Vehicle, Towers, Bungee, and miscellaneous study events.']],
    ['Music and Athletics', '2014 – 2026', [
      'First violin, Pittsburgh Youth Philharmonic Orchestra (2019–2026); ABRSM Piano Grade 8 and Theory Grade 5, both with Distinction; JV soccer, basketball, and track & field.']]]],
  ['Technical skills', [['', '', ['Python, Java, C++, ROS2, OpenCV, Autodesk Fusion 360, FDM 3D printing, CNC milling, mechanical assembly, motor drive, electronic speed controllers, stepper motor control, LiPo power systems']]]],
];
