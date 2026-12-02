import { t } from '../i18n/index.jsx';

/** "Chrome on Windows" from a User-Agent header. */
export function deviceName(agent = '') {
  const find = (list) => list.find(([pattern]) => pattern.test(agent))?.[1];
  const browser = find([[/Edg\//, 'Edge'], [/OPR\//, 'Opera'], [/Firefox\//, 'Firefox'], [/Chrome\/|CriOS/, 'Chrome'], [/Safari\//, 'Safari']]);
  const system = find([[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac OS X/, 'macOS'], [/Linux/, 'Linux']]);
  if (browser && system) return t('{browser} on {system}', { browser, system });
  return browser ?? system ?? (agent.slice(0, 60) || t('Unknown device'));
}
