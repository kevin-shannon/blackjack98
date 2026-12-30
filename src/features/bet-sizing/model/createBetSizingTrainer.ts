import type { Panel } from '../../blackjack/model/types';
import { recommendBet } from './betting';
import type {
  BettingOptions,
  BettingRules,
  BettingSettings,
  RiskProfile,
} from './betting';
import { betSettingsRepository, parseBetSettings } from './settings';

interface BetSizingState {
  started: boolean;
  panel: Panel;
  settings: BettingSettings;
  draft: BettingSettings | null;
  bankroll: number;
  trueCount: number;
  practicing: boolean;
  attempts: number;
  correct: number;
  question: number;
  feedback: { correct: boolean; expected: number } | null;
}

export function createBetSizingTrainer(repository = betSettingsRepository) {
  const settings = parseBetSettings(repository.load());
  let state: BetSizingState = {
    started: false,
    panel: null,
    settings,
    draft: null,
    bankroll: settings.options.startingBankroll,
    trueCount: 3,
    practicing: false,
    attempts: 0,
    correct: 0,
    question: 0,
    feedback: null,
  };
  const listeners = new Set<() => void>();
  const update = (change: Partial<BetSizingState>) => {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  };
  const start = () => {
    const settings = parseBetSettings(state.draft ?? state.settings);
    repository.save(settings);
    update({
      settings,
      draft: null,
      started: true,
      panel: null,
      bankroll: settings.options.startingBankroll,
      trueCount: 3,
      practicing: false,
      attempts: 0,
      correct: 0,
      question: 0,
      feedback: null,
    });
  };
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => state,
    configure: () =>
      update({ panel: 'setup', draft: structuredClone(state.settings) }),
    discardSession: () =>
      update({
        started: false,
        practicing: false,
        feedback: null,
        attempts: 0,
        correct: 0,
        question: 0,
        draft: null,
      }),
    activate: () => update({ panel: null, draft: null }),
    start,
    openPanel: (panel: Panel) =>
      update({
        panel,
        draft:
          panel === 'rules' || panel === 'options'
            ? structuredClone(state.settings)
            : null,
      }),
    closePanel: () =>
      update({
        panel: state.started ? null : 'setup',
        draft: state.started ? null : structuredClone(state.settings),
      }),
    backToMenu: () => update({ panel: 'menu', draft: null }),
    updateRule<K extends keyof BettingRules>(key: K, value: BettingRules[K]) {
      if (!state.draft) return;
      update({
        draft: {
          ...state.draft,
          rules: { ...state.draft.rules, [key]: value },
        },
      });
    },
    updateOption<K extends keyof BettingOptions>(
      key: K,
      value: BettingOptions[K],
    ) {
      if (!state.draft) return;
      update({
        draft: {
          ...state.draft,
          options: { ...state.draft.options, [key]: value },
        },
      });
    },
    saveSetupProfile(risk: RiskProfile) {
      if (state.panel !== 'setup' || !state.draft) return;
      // Save the accepted profile without committing unfinished table settings.
      const settings = {
        ...state.settings,
        options: { ...state.settings.options, risk },
      };
      repository.save(settings);
      update({
        settings,
        draft: { ...state.draft, options: { ...state.draft.options, risk } },
      });
    },
    applySettings() {
      if (!state.draft) return;
      const settings = parseBetSettings(state.draft);
      const changed =
        JSON.stringify(settings) !== JSON.stringify(state.settings);
      repository.save(settings);
      update({
        settings,
        draft: structuredClone(settings),
        ...(changed
          ? {
              feedback: null,
              attempts: 0,
              correct: 0,
              question: state.question + 1,
            }
          : {}),
        ...(settings.options.startingBankroll !==
        state.settings.options.startingBankroll
          ? { bankroll: settings.options.startingBankroll }
          : {}),
      });
    },
    setBankroll(bankroll: number) {
      if (
        state.panel ||
        !Number.isFinite(bankroll) ||
        bankroll < 0 ||
        bankroll > 10000000
      )
        return;
      const roundedBankroll = Math.round(bankroll);
      if (roundedBankroll === state.bankroll) return;
      update({
        bankroll: roundedBankroll,
        feedback: null,
        question: state.question + 1,
      });
    },
    setTrueCount(trueCount: number) {
      if (
        state.panel ||
        !Number.isInteger(trueCount) ||
        trueCount < -2 ||
        trueCount > 8
      )
        return;
      update({ trueCount, feedback: null, question: state.question + 1 });
    },
    setPractice(practicing: boolean) {
      if (state.panel) return;
      update({ practicing, feedback: null, question: state.question + 1 });
    },
    submitBet(answer: number) {
      if (
        !state.started ||
        state.panel ||
        !state.practicing ||
        state.feedback ||
        !Number.isFinite(answer) ||
        answer < 0
      )
        return;
      const expected = recommendBet(
        state.settings,
        state.bankroll,
        state.trueCount,
      ).perHand;
      const correct = answer === expected;
      update({
        attempts: state.attempts + 1,
        correct: state.correct + Number(correct),
        feedback: { expected, correct },
      });
    },
    nextQuestion() {
      if (state.panel || !state.feedback) return;
      // A different count, including unfavorable counts, on every question.
      update({
        trueCount: ((state.trueCount + 2 + 3) % 11) - 2,
        feedback: null,
        question: state.question + 1,
      });
    },
  };
}
export type BetSizingTrainer = ReturnType<typeof createBetSizingTrainer>;
