import { community, names } from '../brand/names.ts';
import { createFeedbackLink } from './feedback.ts';
import './app-footer.css';
import { createInstallControl } from '../../distribution/release.ts';
import { button, el } from './components.ts';

import type { AppIdentity } from '../../distribution/identity.ts';
import { tuno } from '../../distribution/identity.ts';
import { createUpdateControls } from '../../distribution/updates.ts';

/** Native dialogs contain focus, handle Escape, and restore focus to the opener. */
export function createInformationControls(app: AppIdentity = tuno) {
  const dialogs: HTMLElement[] = [];
  const createDialog = (id: string, title: string, content: HTMLElement[]) => {
    const dialog = el('dialog', 'information-dialog');
    dialog.id = id;
    dialog.setAttribute('aria-labelledby', `${id}-heading`);
    const heading = el('h2', '', title);
    heading.id = `${id}-heading`;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const close = button('Close', () => dialog.close());
    const actions = el('div', 'information-actions');
    actions.append(close);
    dialog.append(heading, ...content, actions);
    dialogs.push(dialog);
    return (label: string) => {
      const trigger = button(label, () => {
        // showModal dismisses an unrelated popover. Restore its keyboard path on close.
        if (panel.contains(trigger)) dialog.addEventListener('close', () => {
          if (!panel.isConnected) return;
          panel.showPopover({ source: more });
          trigger.focus();
        }, { once: true });
        dialog.showModal();
      });
      trigger.setAttribute('aria-haspopup', 'dialog');
      trigger.setAttribute('aria-controls', id);
      return trigger;
    };
  };
  const fontPre = el('pre', 'license-text', 'Loading font licenses…');
  const licenses = el('details', 'licenses');
  licenses.append(el('summary', '', 'Font licenses'), fontPre);
  const fontSources = el('p', '', 'Font source and license: ');
  for (const [index, [name, path]] of [['Nunito', 'nunito'], ['Nunito Sans', 'nunitosans']].entries()) {
    if (index) fontSources.append(' · ');
    const link = el('a', '', name);
    link.href = `https://github.com/google/fonts/blob/main/ofl/${path}/OFL.txt`;
    fontSources.append(link);
  }
  const projectPre = el('pre', 'license-text', 'Loading GNU GPLv3 license…');
  const projectTerms = el('details', 'licenses');
  projectTerms.append(el('summary', '', 'GNU GPLv3 license'), projectPre);
  let loadedLicenses: Promise<void> | undefined;
  const ensureLicenses = () => {
    loadedLicenses ??= import('./license-texts.ts').then(({ projectLicense, fontLicenses }) => {
      projectPre.textContent = projectLicense;
      fontPre.textContent = fontLicenses;
    }).catch(() => {
      loadedLicenses = undefined;
      projectPre.textContent = 'Unable to load license text offline. Reopen online to view it.';
      fontPre.textContent = 'Unable to load font licenses offline. Reopen online to view them.';
    });
  };
  licenses.addEventListener('toggle', () => { if (licenses.open) ensureLicenses(); });
  projectTerms.addEventListener('toggle', () => { if (projectTerms.open) ensureLicenses(); });
  const source = el('a', '', 'Source code for this version');
  source.href = document.querySelector<HTMLMetaElement>(`meta[name="${app.id}-source"]`)?.content
    ?? (community ? '/source.zip' : 'https://github.com/butterfras-code/tuno');
  const sourceParagraph = el('p');
  sourceParagraph.append(source);
  const about = createDialog('about-information', `About ${app.name}`, [
    el('p', '', community ? 'An independent music practice suite based on tUno.' : 'Uno’s Practice Tools: tuning, reference tones, tempo, note reading, and rhythm practice with a friend. Free to use, with no ads.'),
    createUpdateControls(app),
    el('p', '', 'Copyright © 2026 Justin Butterfras. The software and original artwork in this build are licensed under the GNU General Public License, version 3 only (GPLv3). You can share and change them under that license. There is no warranty.'),
    sourceParagraph, projectTerms,
    el('p', '', 'Bundled fonts include their complete license notices below.'), fontSources, licenses,
  ]);
  const supportLink = () => {
    const link = el('a', 'control', 'Support on Ko-fi');
    link.href = 'https://ko-fi.com/qjayapp';
    return link;
  };
  const uno = community ? null : createDialog('uno-information', 'Meet Uno', [
    el('p', '', 'Uno was my first dog and my best friend. Always the goodest boy.'),
    el('p', '', 'I was sick of being sad when reminded of him, so now he can bring a little joy into our lives every day.'),
    el('p', '', 'If you find value in this project, please consider giving time or service to your local animal shelter—or, if you must, supporting this project via the link below so I can make more cute things.'),
    supportLink(),
  ]);
  const privacy = createDialog('privacy-information', 'Your privacy', [
    el('p', '', 'When you use a tool that listens, your microphone audio is processed on your device. The tools do not record it or send it to a server.'),
    el('p', '', 'Your solo practice settings and progress are saved in this browser when storage is available. Clear this site’s data in your browser to remove them.'),
    el('p', '', `${names.board} saves messages, drawings and name lists in this browser. Anyone using this browser profile can see them. Downloads omit name lists unless you include them. Opening a QR destination visits that website.`),
    el('p', '', 'Joining a class gives you a nickname. The room keeps the class activity, its settings and student nicknames. Anyone with the code can open the projector. It shows the class activity and examples your teacher chooses. Only the teacher sees the class roster.'),
    el('p', '', `Independent class activities keep answers and scores on your device. In a shared ${names.tunotes} Practice round, your teacher sees your nickname and your answer to the current note. In a class Challenge, your device sends your range and result summary when the attempt ends.`),
    el('p', '', `In ${names.rhythm}, your counts stay on your device until you tap Submit. The room saves your latest submission with your nickname. Your teacher can see who submitted and privately read your answer. If your teacher projects it, classmates see a copy of your counts without your nickname.`),
    el('p', '', 'Starting another activity or round clears the previous answers. Ending the class deletes the room data. Otherwise the room expires eight hours after it was created and its data is deleted.'),
    el('p', '', `There are no ads or tracking analytics in ${names.suite}. Opening the website or getting an update uses the internet. Open each tool online first. Once it says “Offline ready,” you can practice solo without a connection.`),
  ]);
  const tips = createDialog('tips-information', 'Tech tips', [
    el('p', '', 'Open each tool online and wait for “Offline ready” before practicing without a connection. Use Install for browser-specific installation help.'),
    el('p', '', 'If the tuner cannot hear your instrument, check your microphone permission and move closer to the mic.'),
    el('p', '', 'Noise cancellation or voice isolation can filter out musical notes. Try turning these features off in your device or headset settings if the signal is weak.'),
  ]);
  const accessibility = createDialog('accessibility-information', 'Accessibility', [
    el('p', '', 'Use Tab and Shift + Tab to move between controls. Press Enter to follow a link or Space to press a button. Escape closes a menu or dialog.'),
    el('p', '', 'Use browser zoom to enlarge the page. Turn on reduced motion in your device settings to limit animation. Choose Appearance to change the contrast between the page and the music.'),
  ]);
  const footerNavigation = el('nav', 'information-navigation');
  footerNavigation.setAttribute('aria-label', 'Information and installation');
  const more = button('More');
  const panel = el('div', 'footer-more');
  panel.popover = 'auto';
  more.popoverTargetElement = panel;
  const help = tips('Help');
  help.ariaLabel = 'Tech help';
  footerNavigation.append(accessibility('Accessibility'), help, more, panel);
  panel.append(createInstallControl(app), about('About'), ...(uno ? [uno('Uno')] : []), privacy('Privacy'), ...(community ? [] : [createFeedbackLink()]));
  const resources = el('a', 'control', 'Teacher Resources');
  resources.href = '/resources/';
  panel.append(resources);
  return { footerNavigation, dialogs, panel };
}
