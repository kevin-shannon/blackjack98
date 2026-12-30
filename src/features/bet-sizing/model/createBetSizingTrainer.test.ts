import { describe, expect, it, vi } from 'vitest';
import { createBetSizingTrainer } from './createBetSizingTrainer';
import { DEFAULT_BET_SETTINGS } from './settings';

function setup() {
  const repository = {
    load: () => ({
      ...DEFAULT_BET_SETTINGS,
      options: {
        ...DEFAULT_BET_SETTINGS.options,
        risk: { mode: 'manual' as const, gamma: 2 },
      },
    }),
    save: vi.fn(),
  };
  return { repository, trainer: createBetSizingTrainer(repository) };
}

describe('Bet Sizing session', () => {
  it('saves only the accepted risk profile before setup finishes', () => {
    const { trainer, repository } = setup();
    trainer.configure();
    trainer.updateRule('decks', 2);
    const risk = { mode: 'survey' as const, guaranteed: 0.75, multiplier: 0.5 };
    trainer.saveSetupProfile(risk);
    expect(repository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        rules: expect.objectContaining({ decks: 6 }),
        options: expect.objectContaining({ risk }),
      }),
    );
    expect(trainer.getSnapshot().draft?.rules.decks).toBe(2);
    trainer.backToMenu();
    trainer.configure();
    expect(trainer.getSnapshot().draft?.options.risk).toEqual(risk);
  });
  it('keeps setting drafts separate and applies them without losing the live bankroll', () => {
    const { trainer, repository } = setup();
    trainer.configure();
    trainer.start();
    trainer.setBankroll(5000);
    trainer.openPanel('options');
    trainer.updateOption('resize', 'starting');
    trainer.closePanel();
    expect(trainer.getSnapshot().settings.options.resize).toBe('current');
    trainer.openPanel('options');
    trainer.updateOption('resize', 'starting');
    trainer.applySettings();
    expect(trainer.getSnapshot()).toMatchObject({
      bankroll: 5000,
      panel: 'options',
      settings: { options: { resize: 'starting' } },
    });
    expect(repository.save).toHaveBeenCalled();
    trainer.closePanel();
    trainer.openPanel('options');
    trainer.updateOption('startingBankroll', 20000);
    trainer.applySettings();
    expect(trainer.getSnapshot().bankroll).toBe(20000);
  });

  it('grades once, blocks changes behind a dialog, and preserves feedback when resuming', () => {
    const { trainer } = setup();
    trainer.configure();
    trainer.start();
    trainer.setPractice(true);
    trainer.submitBet(66.5);
    expect(trainer.getSnapshot()).toMatchObject({
      attempts: 1,
      correct: 0,
      feedback: { expected: 30, correct: false },
    });
    trainer.submitBet(30);
    expect(trainer.getSnapshot().attempts).toBe(1);
    trainer.openPanel('menu');
    trainer.nextQuestion();
    trainer.setBankroll(0);
    expect(trainer.getSnapshot()).toMatchObject({
      bankroll: 10000,
      trueCount: 3,
    });
    trainer.activate();
    expect(trainer.getSnapshot().feedback).not.toBeNull();
    trainer.nextQuestion();
    expect(trainer.getSnapshot().trueCount).toBe(6);
    trainer.submitBet(90);
    expect(trainer.getSnapshot()).toMatchObject({ attempts: 2, correct: 1 });
  });

  it('clears a graded answer after a bankroll change and restores the starting bankroll on reset', () => {
    const { trainer } = setup();
    trainer.configure();
    trainer.start();
    trainer.setPractice(true);
    trainer.submitBet(30);
    trainer.setBankroll(5000);
    expect(trainer.getSnapshot().feedback).toBeNull();
    trainer.submitBet(15);
    expect(trainer.getSnapshot()).toMatchObject({ attempts: 2, correct: 2 });
    trainer.setBankroll(5000.49);
    expect(trainer.getSnapshot()).toMatchObject({
      bankroll: 5000,
      feedback: { correct: true },
    });
    trainer.setBankroll(5000.6);
    expect(trainer.getSnapshot()).toMatchObject({
      bankroll: 5001,
      feedback: null,
    });
    trainer.setBankroll(NaN);
    trainer.setBankroll(-5);
    trainer.setBankroll(Infinity);
    expect(trainer.getSnapshot().bankroll).toBe(5001);
    trainer.start();
    expect(trainer.getSnapshot()).toMatchObject({
      bankroll: 10000,
      attempts: 0,
      correct: 0,
      practicing: false,
    });
    trainer.discardSession();
    expect(trainer.getSnapshot().started).toBe(false);
  });
});
