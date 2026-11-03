import { useSyncExternalStore } from 'react';
import { useModeNavigation } from '../../../app/ModeNavigation';
import { ModeMenu } from '../../../app/ModeMenu';
import { Dialog } from '../../../shared/ui/Dialog';
import { ActionButton } from '../../../shared/ui/ActionButton';
import { SettingsActions } from '../../../shared/ui/SettingsActions';
import { BetOptionFields, BetRuleFields } from './BetSettingsFields';

export function BetDialogs() {
  const { betTrainer: trainer } = useModeNavigation();
  const state = useSyncExternalStore(trainer.subscribe, trainer.getSnapshot);
  const { panel, settings, draft } = state;
  const selected = draft ?? settings;
  if (panel === 'menu') return <ModeMenu />;
  if (panel === 'setup' || panel === 'rules' || panel === 'options') {
    const setup = panel === 'setup';
    return (
      <Dialog
        title={`Blackjack 98 — Bet Sizing ${setup ? 'Setup' : panel === 'rules' ? 'Rules' : 'Options'}`}
        className={setup ? 'setup-modal' : 'settings-modal bet-settings-modal'}
        onCancel={setup ? trainer.backToMenu : trainer.closePanel}
      >
        <div className="setup-topline">
          {setup && <div className="dialog-cap">TRAIN · BET SIZING</div>}
          <h2>
            {setup
              ? 'BUILD YOUR BET RAMP'
              : panel === 'rules'
                ? 'TABLE RULES'
                : 'BANKROLL & BETS'}
          </h2>
          <p>
            {setup
              ? 'See how your count, bankroll, and risk choice change the bet.'
              : 'Apply changes to recalculate the ramp and restart practice accuracy.'}
          </p>
        </div>
        <div className={setup ? 'setup-scroll' : 'bet-settings-scroll'}>
          {(setup || panel === 'rules') && (
            <fieldset className="win-group">
              <legend>Table rules</legend>
              <div className="settings-form">
                <BetRuleFields
                  rules={selected.rules}
                  onChange={trainer.updateRule}
                />
              </div>
            </fieldset>
          )}
          {(setup || panel === 'options') && (
            <fieldset className="win-group">
              <legend>Bankroll & bets</legend>
              <div className="settings-form">
                <BetOptionFields
                  options={selected.options}
                  onChange={trainer.updateOption}
                />
              </div>
            </fieldset>
          )}
          <p className="setting-hint">
            Educational Kelly estimates, rounded down to playable chips. These
            are not simulator-calibrated optimal bets or risk-of-ruin
            predictions.
          </p>
        </div>
        {setup ? (
          <div className="modal-actions setup-actions">
            <ActionButton onClick={trainer.backToMenu}>BACK</ActionButton>
            <ActionButton className="primary" onClick={trainer.start}>
              START BET SIZING
            </ActionButton>
          </div>
        ) : (
          <SettingsActions
            dirty={JSON.stringify(draft) !== JSON.stringify(settings)}
            onApply={trainer.applySettings}
            onClose={trainer.closePanel}
          />
        )}
      </Dialog>
    );
  }
  if (panel === 'reset')
    return (
      <Dialog
        title="Blackjack 98 — New Bet Sizing Session"
        className="reset-modal"
        onCancel={trainer.closePanel}
      >
        <h2>NEW SESSION?</h2>
        <p>
          Restore the starting bankroll and clear practice accuracy. Your rules
          and bet settings stay saved.
        </p>
        <div className="modal-actions settings-actions">
          <ActionButton onClick={trainer.start}>OK</ActionButton>
          <ActionButton onClick={trainer.closePanel}>Cancel</ActionButton>
        </div>
      </Dialog>
    );
  if (panel === 'help')
    return (
      <Dialog
        title="Blackjack 98 — Bet Sizing Help"
        className="settings-modal help-modal"
        onCancel={trainer.closePanel}
      >
        <h2>FROM COUNT TO BET</h2>
        <ul className="rules-list">
          <li>
            Use the Hi-Lo true count before the deal. The teaching model starts
            with an approximate rule-dependent house edge, then adds 0.50
            percentage points per true count. Correct basic strategy and Hi-Lo
            deviations are assumed; there is no separate deviation bonus.
          </li>
          <li>
            Full Kelly ≈ sizing bankroll × positive edge ÷ 1.3. Half Kelly uses
            half that wager; quarter Kelly uses a quarter. These are fractions
            of the calculated bet, not fractions of your entire bankroll.
          </li>
          <li>
            With two equal hands, each wager uses 1.3 + 0.5 in the denominator
            to account for the shared dealer. The comparison is per round; it
            does not predict profit per hour or per shoe.
          </li>
          <li>
            Bets round down to the selected chip increment. One unit is your
            table minimum; it is a way to express the wager, not a limit on it.
            For example, a $66.50 calculation becomes $65 with $5 chips.
          </li>
          <li>
            There is no spread cap by default. You can enable Limit bet spread
            in Options to explore a separate table or personal restriction. A
            1–12 cap with a $5 unit stops at $60, even if Kelly calls for more.
          </li>
          <li>
            The current bankroll always limits affordability. A reserve of 8.5
            wagers per spot covers four doubled split hands plus insurance. A
            Kelly bet below the smallest playable bet follows your When Kelly is
            below minimum setting: sit out, or play the affordable minimum.
            Minimum bets above Kelly are labeled explicitly.
          </li>
          <li>
            Change Current bankroll to try a win or a downswing.
            Current-bankroll sizing resizes the ramp immediately.
            Starting-bankroll sizing keeps the original ramp, subject to
            available funds; it becomes more aggressive relative to your
            remaining money after losses.
          </li>
          <li>
            Playing the minimum at unfavorable counts costs EV and is a table
            constraint, not a Kelly recommendation. Penetration affects how
            often counts occur, so it is not used to multiply the edge at a
            given count.
          </li>
          <li>
            Practice hides the ramp. Enter the rounded initial bet per hand, or
            zero to sit out, then review the calculation. Practice questions do
            not win or lose money; bankroll changes are ones you enter.
          </li>
        </ul>
        <p className="setting-hint">
          The edge curve, constant variance, and covariance are approximations.
          Exact ramps require simulation with the rules, count convention, and
          playing strategy.
        </p>
        <p className="setting-hint">
          References:{' '}
          <a
            href="https://wizardofodds.com/gambling/kelly-criterion/"
            target="_blank"
            rel="noreferrer"
          >
            Kelly
          </a>{' '}
          ·{' '}
          <a
            href="https://wizardofodds.com/games/blackjack/rule-variations/"
            target="_blank"
            rel="noreferrer"
          >
            Rule effects
          </a>{' '}
          ·{' '}
          <a
            href="https://wizardofodds.com/games/blackjack/variance/"
            target="_blank"
            rel="noreferrer"
          >
            Covariance
          </a>{' '}
          ·{' '}
          <a
            href="https://www.blackjackapprenticeship.com/how-true-count-changes-your-edge-in-blackjack/"
            target="_blank"
            rel="noreferrer"
          >
            Hi-Lo edge estimate
          </a>
        </p>
        <div className="modal-actions settings-actions">
          <ActionButton onClick={trainer.closePanel}>OK</ActionButton>
        </div>
      </Dialog>
    );
  return null;
}
