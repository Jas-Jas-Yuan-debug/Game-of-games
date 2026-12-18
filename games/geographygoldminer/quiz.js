(() => {
  'use strict';

  const dialog = document.getElementById('field-quiz');
  const element = (id) => document.getElementById('quiz-' + id);
  const prompt = element('prompt');
  const choices = element('choices');
  const feedback = element('feedback');
  const meter = element('progress');
  const hint = element('hint');
  const next = element('next');
  const reading = element('reading');
  let attempt;

  function current() {
    return attempt.questions[attempt.position];
  }

  function passage(question = current()) {
    return attempt.notes?.[question.reading];
  }

  function showBalance() {
    const coins = attempt.wallet.coins;
    element('balance').textContent = (attempt.practice ? 'Practice coins' : 'Coins') + ' · ' + coins;
  }

  function chargeMistake() {
    const wallet = attempt.wallet;
    // Coins are whole units. Always deduct at least one from a positive balance.
    const loss = window.expeditionProgress.penalty(wallet);
    attempt.onPenalty();
    showBalance();
    return loss ? '−' + loss + (loss === 1 ? ' coin. ' : ' coins. ') : 'No coins left to lose. ';
  }

  function showQuestion() {
    showBalance();
    const question = current();
    const note = passage(question);
    attempt.correct = false;
    element('step').textContent = 'Question ' + (attempt.position + 1) + ' of ' + attempt.questions.length;
    meter.max = attempt.questions.length;
    meter.value = attempt.position;
    prompt.textContent = question.prompt;
    choices.replaceChildren(...question.choices.map((choice, index) => {
      const button = document.createElement('button');
      button.className = 'secondary quiz-choice';
      button.type = 'button';
      button.dataset.choice = index;
      button.textContent = choice;
      return button;
    }));
    feedback.textContent = '';
    delete feedback.dataset.correct;
    hint.hidden = false;
    hint.textContent = note ? 'Reread the notes' : 'Show a clue';
    reading.hidden = true;
    if (note) {
      hint.setAttribute('aria-controls', reading.id);
      hint.setAttribute('aria-expanded','false');
      element('reading-title').textContent = note.title;
      element('reading-copy').textContent = note.text;
    } else {
      hint.removeAttribute('aria-controls');
      hint.removeAttribute('aria-expanded');
    }
    next.hidden = true;
  }

  function open(options) {
    if (dialog.open) return;
    attempt = { ...options };
    element('kind').textContent = options.kind;
    element('title').textContent = options.title;
    element('back').textContent = options.backLabel;
    showQuestion();
    dialog.showModal();
    prompt.focus();
  }

  choices.addEventListener('click', (event) => {
    const choice = event.target.closest('button[data-choice]');
    if (!attempt || !choice || attempt.correct) return;
    const question = current();
    if (Number(choice.dataset.choice) !== question.answer) {
      choice.dataset.answer = 'incorrect';
      const note = passage(question);
      feedback.textContent = chargeMistake() + (note ? 'Try again. Look for the answer under “' + note.title + '” in the notes.' :
        'Try again. ' + question.hint);
      return;
    }

    attempt.correct = true;
    const answered = attempt.position + 1;
    attempt.onCorrect(answered);
    choice.dataset.answer = 'correct';
    feedback.dataset.correct = '';
    feedback.textContent = 'Correct. ' + question.explanation;
    meter.value = answered;
    hint.hidden = true;
    next.textContent = answered === attempt.questions.length ? attempt.continueLabel : 'Next question';
    next.hidden = false;
    next.focus();
    for (const button of choices.children) button.disabled = true;
  });

  hint.addEventListener('click', () => {
    if (!passage()) {
      feedback.textContent = current().hint;
      return;
    }
    reading.hidden = !reading.hidden;
    hint.setAttribute('aria-expanded', String(!reading.hidden));
    if (!reading.hidden) reading.scrollIntoView({ block: 'nearest' });
  });

  next.addEventListener('click', () => {
    if (!attempt?.correct) return;
    attempt.position += 1;
    if (attempt.position < attempt.questions.length) {
      showQuestion();
      prompt.focus();
      return;
    }
    const complete = attempt.onComplete;
    attempt = null;
    dialog.close();
    complete();
  });

  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    const dismiss = attempt?.onDismiss;
    attempt = null;
    dismiss?.();
  });

  // Menus follow the same answer and continue handlers used by the player.
  function pilotStep() {
    if (!attempt || !dialog.open || attempt.notes) return;
    if (attempt.correct) next.click();
    else choices.children[current().answer]?.click();
  }

  window.fieldQuiz = { open, pilotStep, isOpen: () => dialog.open };
})();
