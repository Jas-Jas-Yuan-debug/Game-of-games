(() => {
  'use strict';

  const stage = document.getElementById('outpost-stage');
  const keeper = stage.querySelector('.outpost-keeper');
  const caption = document.getElementById('outpost-line');
  const questions = document.getElementById('outpost-questions');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const sound = window.mineAudio;
  const entranceDuration = 1440;
  const gestureDuration = 2200;
  stage.style.setProperty('--outpost-gesture-time', gestureDuration + 'ms');

  const greetings = {
    welcome: {
      gesture: 'wave',
      text: 'Merry Christmas! I’m Alfred Wegener. Spend coins on gear or missing samples. Build an exhibit and try a 3D hunt for 60 coins!',
    },
    returning: {
      gesture: 'wave',
      text: 'Welcome back! The lights are up in the Exhibit Hall. Check the shelf to see what you can build with this haul.',
    },
  };

  const tips = [
    {
      topic: 'gear', gesture: 'pipe',
      text: 'Caught a boulder? While the claw reels in, press P or tap Air Pipe to drop the load. Each blast uses one pipe.',
    },
    {
      topic: 'build', gesture: 'sample',
      text: 'Haul exhibit materials like limestone or obsidian. These finds pay coins and put a sample in your crate.',
    },
    {
      topic: 'explore', gesture: 'point',
      text: 'Choose Read exhibit to see what the builders used and why. Explore the model with Inspect in 3D. You can reread the notes during the quiz.',
    },
    {
      topic: 'gear', gesture: 'lamp',
      text: 'The Survey Lamp draws an aiming line in the next mine. Press Space or tap Drop claw when it lines up with the find you want.',
    },
    {
      topic: 'build', gesture: 'point',
      text: 'Choose Enter Exhibit Hall and tap an unfinished model. Its plans show the samples you need. Look for “Next at” to find a mine with that sample.',
    },
    {
      topic: 'explore', gesture: 'lamp',
      text: 'After the Great Pyramid quiz, choose Meet Osiris to replay his arrival. Try Light the passage to see the limestone blocks.',
    },
    {
      topic: 'gear', gesture: 'present',
      text: 'Strength Potion helps pull up heavy loads. Turbo Reel speeds up the return. Wide Grip makes it easier to catch off-center finds. All three activate in the next mine.',
    },
    {
      topic: 'build', gesture: 'present',
      text: 'When the shelf says Ready to build, open that exhibit and press its build button. Building uses samples from your crate and opens the finished model.',
    },
    {
      topic: 'explore', gesture: 'sample',
      text: 'At the Obsidian point, choose Tilt the point, then Compare the glass. You can see the rough stone next to the shaped point.',
    },
    {
      topic: 'gear', gesture: 'approve',
      text: 'A Pocket Watch gives you 12 extra seconds in the next mine. The Lift Spring reels heavy loads in faster for the rest of the expedition.',
    },
    {
      topic: 'build', gesture: 'approve',
      text: 'Try the Great Pyramid of Giza. Gather five limestone samples, then open its plans and choose Stack limestone blocks.',
    },
    {
      topic: 'explore', gesture: 'point',
      text: 'After the Code of Hammurabi quiz, call Gilgamesh to the assembly. Try Read the marks to compare the clay tablet and the basalt stele.',
    },
    {
      topic: 'gear', gesture: 'sample',
      text: 'The Rock Study Guide earns extra coins for rocks like basalt and marble. The Lucky Pouch does the same for gold nuggets.',
    },
    {
      topic: 'explore', gesture: 'present',
      text: 'At the Taj Mahal, choose Watch the moon rise. Tap different places in the pool to send ripples through the reflection.',
    },
    {
      topic: 'explore', gesture: 'approve',
      text: 'At Mount Rushmore, choose Spotlight the faces, then Try the chisel. Watch for granite dust as the chisel moves.',
    },
    {
      topic: 'explore', gesture: 'point',
      text: 'At Petra’s Treasury, choose Send the caravan, then Find the rock layers to look closely at the sandstone cliff.',
    },
    {
      topic: 'explore', gesture: 'sample',
      text: 'Tap two minerals in the Mineral study tray to see which one scratches the other. Use Clear choices to start a new comparison.',
    },
    {
      topic: 'build', gesture: 'sample',
      text: 'Use granite for Machu Picchu, sandstone for Stonehenge, and granodiorite for the Rosetta Stone. Each plan shows the required samples.',
    },
    {
      topic: 'explore', gesture: 'point',
      text: 'After their quizzes, trace the terraces at Machu Picchu, watch dawn at Stonehenge, or tap the three scripts on the Rosetta Stone.',
    },
    {
      topic: 'field', gesture: 'approve',
      text: 'Meet your haul target to open the field quiz. Use a clue if you need one. Three correct answers take you on to the next stop.',
    },
    {
      topic: 'field', gesture: 'approve',
      text: 'Watch the clock and try shallow finds first. A small gem near the surface can be quicker to haul than a big one deep down.',
    },
    {
      topic: 'field', gesture: 'sample',
      text: 'Found a Mesosaurus fossil? Open Fossils & drift in the Guidebook to see how it helped scientists piece together Pangaea.',
    },
  ];

  const purchases = {
    cart: {gesture:'approve', text:'One extra slot fitted! Your bigger cart travels with you into Expert mode.'},
    steady: {gesture:'approve', text:'A slower swing gives you more time to line up your next drop.'},
    finder: {gesture:'lamp', text:'Look for the gold rings. Each of those finds is worth at least 50 coins.'},
    winch: {gesture:'present', text:'Your winch helps the claw travel through water and sand.'},
    study: { gesture: 'sample', text: 'The Rock Study Guide is yours. Bring me more rocks and I’ll pay extra for them.' },
    potion: { gesture: 'approve', text: 'One Strength Potion, packed. It kicks in as soon as you enter the next mine.' },
    reel: { gesture: 'present', text: 'Turbo Reel, packed for the next mine. That claw will be back in a flash.' },
    grip: { gesture: 'present', text: 'Wide Grip, packed for the next mine. It can grab finds a little farther to either side.' },
    lens: { gesture: 'lamp', text: 'Survey Lamp, packed for the next mine. Follow its aiming line before you drop.' },
    pouch: { gesture: 'approve', text: 'That Lucky Pouch will earn you extra coins on every gold nugget.' },
    spring: { gesture: 'approve', text: 'Lift Spring fitted. It’ll pull in those heavy loads faster.' },
    pipes: { gesture: 'pipe', text: 'Air Pipe in your pack. Press P or tap Air Pipe when you need to drop a load.' },
    bonus: { gesture: 'approve', text: 'Here’s your Pocket Watch. Twelve extra seconds on the next shift.' },
  };

  const tipPositions = new Map();
  let arrivalTimer;
  let gestureTimer;
  let currentGesture;

  function clearGesture() {
    clearTimeout(gestureTimer);
    stage.classList.remove('speaking');
    delete stage.dataset.gesture;
  }

  function animateReply() {
    clearGesture();
    stage.dataset.gesture = currentGesture;
    if (reducedMotion.matches) return;
    void keeper.offsetWidth;
    stage.classList.add('speaking');
    gestureTimer = setTimeout(clearGesture, gestureDuration);
  }

  function say({ text, gesture }) {
    caption.textContent = text;
    currentGesture = gesture;
    if (!stage.classList.contains('arriving')) animateReply();
  }

  function enter(firstStop) {
    if (!reducedMotion.matches) {
      stage.classList.add('arriving');
      arrivalTimer = setTimeout(() => {
        stage.classList.remove('arriving');
        sound.playCue('dock');
        animateReply();
      }, entranceDuration);
    }
    say(firstStop ? greetings.welcome : greetings.returning);
  }

  function leave() {
    clearTimeout(arrivalTimer);
    stage.classList.remove('arriving');
    clearGesture();
  }

  questions.addEventListener('click', (event) => {
    const button = event.target.closest('[data-outpost-topic]');
    if (!button) return;
    const topic = button.dataset.outpostTopic;
    const replies = topic === 'all' ? tips : tips.filter((reply) => reply.topic === topic);
    const position = tipPositions.get(topic) ?? 0;
    say(replies[position]);
    tipPositions.set(topic, (position + 1) % replies.length);
  });

  window.mineOutpost = { enter, leave, purchase: (id) => say(purchases[id]) };
})();
