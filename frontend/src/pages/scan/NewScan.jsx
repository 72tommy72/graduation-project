import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import Icon from '../../components/Icon.jsx';
import { useToast, useToastError } from '../../components/Toasts.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useCamera } from '../../hooks/useCamera.js';
import { useMounted } from '../../hooks/useMounted.js';
import { useIsDesktop } from '../../hooks/useIsDesktop.js';
import { useObjectUrl } from '../../hooks/useObjectUrl.js';
import { errorText } from '../../lib/errors.js';
import { cx } from '../../lib/format.js';
import { toJpeg } from '../../lib/image.js';
import { getLanguage, t } from '../../i18n/index.jsx';

// With ROBOFLOW_MOCK=true the server lets us choose a simulated outcome, for testing.
const MOCK_RESULTS = ['', 'anemia', 'non_anemia', 'inconclusive', 'not_eye'];

export default function NewScan() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const toastError = useToastError();
  const mounted = useMounted();
  const [search] = useSearchParams();
  const mockAllowed = search.has('mock');
  const isDesktop = useIsDesktop();

  const [photo, setPhoto] = useState(null);
  const photoUrl = useObjectUrl(photo);
  const camera = useCamera();
  const [phase, setPhase] = useState(null); // null | 'working' | 'notEye'
  const [notEyeMessage, setNotEyeMessage] = useState('');
  const [mock, setMock] = useState('');
  const fileInput = useRef(null);
  const cancelled = useRef(false);
  const cameraPanel = useRef(null);
  const previewPanel = useRef(null);
  const consentPanel = useRef(null);

  // --- consent -------------------------------------------------------------
  const needsConsent = !user.consent.disclaimerAccepted;
  const [checked, setChecked] = useState(false);
  const language = getLanguage();
  useEffect(() => {
    setChecked(false); // the text changed, so it has to be accepted again
  }, [language]);
  const disclaimer = useAsync(
    () => (needsConsent ? api(`/users/disclaimer?lang=${language}`) : Promise.resolve(null)),
    [needsConsent, language],
  );
  const text = disclaimer.data?.data;
  useEffect(() => {
    if (disclaimer.error) toastError(disclaimer.error);
  }, [disclaimer.error, toastError]);

  const showConsent = () => consentPanel.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  useEffect(() => {
    if (needsConsent) showConsent();
  }, [needsConsent, text]);

  const [agreeing, runAgree] = useAction((err) => {
    toastError(err);
    if (err.code === 'DISCLAIMER_OUTDATED') {
      setChecked(false);
      disclaimer.retry();
    }
  });
  const agree = () =>
    runAgree(async () => {
      const { data } = await api('/users/me/consent', { method: 'POST', body: { disclaimerVersion: text.version } });
      setUser(data.user);
      toast(t('Thank you. You can scan now.'));
    });

  // --- choosing a photo ----------------------------------------------------
  const loadFile = async (picked) => {
    if (!picked) return;
    if (!['image/jpeg', 'image/png'].includes(picked.type)) {
      toast(t('Use a JPEG or PNG photo.'), 'error');
      return;
    }
    try {
      const bitmap = await createImageBitmap(picked, { imageOrientation: 'from-image' });
      setPhoto(await toJpeg(bitmap, bitmap.width, bitmap.height));
      bitmap.close();
      camera.stop();
    } catch {
      toast(t('Could not read this image.'), 'error');
    }
  };
  const browse = (event) => {
    if (event.target !== fileInput.current) fileInput.current.click();
  };
  const pickFile = (event) => {
    loadFile(event.target.files[0]);
    event.target.value = '';
  };
  const drop = (event) => {
    event.preventDefault();
    loadFile(event.dataTransfer.files[0]);
  };
  const capture = async () => {
    const video = camera.videoRef.current;
    if (!video.videoWidth) return;
    setPhoto(await toJpeg(video, video.videoWidth, video.videoHeight));
    camera.stop();
  };

  useEffect(() => {
    if (camera.active) cameraPanel.current.scrollIntoView({ behavior: 'smooth' });
  }, [camera.active]);
  useEffect(() => {
    if (photoUrl) previewPanel.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [photoUrl]);
  useEffect(() => {
    if (phase) window.scrollTo(0, 0);
  }, [phase]);

  // --- analysis -------------------------------------------------------------
  const [analysing, runAnalysis] = useAction();
  const analyse = () =>
    runAnalysis(async () => {
      if (!photo) return;
      if (needsConsent) {
        showConsent();
        return;
      }
      const body = new FormData();
      body.append('image', photo, 'eye.jpg');
      camera.stop();
      cancelled.current = false;
      setPhase('working');
      try {
        const { data } = await api('/scans', { method: 'POST', body, headers: mock ? { 'X-Mock-Result': mock } : {} });
        if (mounted.current && !cancelled.current) navigate(`/results/${data.scan.id}`);
      } catch (err) {
        if (!mounted.current || cancelled.current) return;
        if (err.code === 'NOT_AN_EYE_IMAGE') {
          setNotEyeMessage(err.message);
          setPhase('notEye');
          return;
        }
        setPhase(null);
        if (err.code === 'CONSENT_REQUIRED') {
          setChecked(false);
          setUser({ ...user, consent: { ...user.consent, disclaimerAccepted: false } });
          return;
        }
        toast(errorText(err), 'error');
      }
    });
  const cancelScan = () => {
    cancelled.current = true;
    setPhase(null);
  };
  const retry = () => {
    setPhoto(null);
    setPhase(null);
  };

  if (!isDesktop && phase) {
    return (
      <>
        {phase === 'working' && (
          <div className="pt-8" data-testid="working">
            <main className="flex flex-col relative w-full h-full bg-surface flex-grow">
              <div className="flex flex-col w-full px-margin pb-space-2xl space-y-space-lg">
                <div className="flex flex-col items-center text-center pt-space-sm space-y-space-xs">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary-fixed text-on-secondary-fixed">
                    <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
                    {' '}
                    <span className="font-label-sm text-label-sm">
                      {t('Analysis in progress')}
                    </span>
                  </div>
                  <h1 className="font-headline-lg-mobile text-headline-lg-mobile text-primary tracking-tight">
                    {t('Analysing your photo…')}
                  </h1>
                  <p className="font-body-sm text-body-sm text-on-surface-variant max-w-xs">
                    {t('This usually takes a few seconds.')}
                  </p>
                </div>
                <div className="w-full bg-surface-container-lowest rounded-xl p-space-md shadow-md overflow-hidden relative">
                  <div className="relative w-full aspect-[4/3] rounded-lg overflow-hidden bg-surface-container">
                    <img className="w-full h-full object-cover" data-testid="photo" src={photoUrl} />
                    <div className="absolute inset-0 bg-primary/10 pointer-events-none" />
                    <div className="absolute bottom-5 left-1/2 -translate-x-1/2 w-48 h-20 rounded-xl bg-secondary-container/20 shadow-lg flex items-center justify-center pointer-events-none">
                      <div className="absolute top-1 start-2 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-secondary animate-ping" />
                        {' '}
                        <span className="font-caption text-caption text-secondary font-medium tracking-wide">
                          {t('Lower eyelid')}
                        </span>
                      </div>
                      <svg className="w-full h-full p-1 opacity-70" fill="none" viewBox="0 0 180 70">
                        <path d="M 10 20 C 40 55, 140 55, 170 20" stroke="#fd789a" strokeDasharray="4 3" strokeLinecap="round" strokeWidth="2.5" />
                      </svg>
                    </div>
                    <div className="absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-secondary-container to-transparent opacity-90 shadow-md animate-[bounce_2.5s_infinite]">
                      <div className="w-full h-10 -mt-5 bg-gradient-to-b from-secondary-container/30 to-transparent blur-sm" />
                    </div>
                  </div>
                  <div className="mt-space-md text-center px-space-xs">
                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      {t('Looking at the colour of the inner eyelid.')}
                    </p>
                  </div>
                </div>
                <div className="w-full bg-surface-container-lowest rounded-xl p-space-md shadow-sm space-y-space-md">
                  <div className="flex items-center justify-between">
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                      {t('Progress')}
                    </span>
                    {' '}
                    <span className="font-caption text-caption text-secondary font-semibold">
                      {t('Step 2 of 3')}
                    </span>
                  </div>
                  <div className="space-y-space-md">
                    <div className="flex items-start gap-space-sm">
                      <div className="w-6 h-6 rounded-full bg-[#E8F5E9] text-[#1F7A4D] flex items-center justify-center shrink-0 mt-0.5">
                        <Icon name="check" className="text-base font-bold" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-body-sm text-body-sm font-semibold text-on-surface leading-tight">
                          {t('Checking the photo shows the inner eyelid')}
                        </p>
                        <p className="font-caption text-caption text-[#1F7A4D] font-medium mt-0.5">
                          {t('Photo accepted')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-space-sm">
                      <div className="w-6 h-6 rounded-full bg-primary-fixed text-primary-container flex items-center justify-center shrink-0 mt-0.5">
                        <svg className="w-4 h-4 animate-spin text-primary-container" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                          <path className="opacity-75" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" fill="currentColor" />
                        </svg>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-body-sm text-body-sm font-semibold text-primary-container leading-tight">
                          {t('Looking for signs of anemia')}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-secondary animate-pulse" />
                          <p className="font-caption text-caption text-secondary font-medium">
                            {t('Estimating signs of anemia')}
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-start gap-space-sm opacity-60">
                      <div className="w-6 h-6 rounded-full bg-surface-container-high text-on-surface-variant flex items-center justify-center shrink-0 mt-0.5">
                        <span className="w-2 h-2 rounded-full bg-outline" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-body-sm text-body-sm font-medium text-on-surface leading-tight">
                          {t('Saving your result')}
                        </p>
                        <p className="font-caption text-caption text-on-surface-variant mt-0.5">
                          {t('Only the result is kept, not your photo')}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex justify-center pt-space-xs">
                  <button className="px-space-lg py-2 text-primary font-label-md text-label-md hover:underline active:scale-95 transition-all" type="button" onClick={cancelScan}>
                    {t('Cancel scan')}
                  </button>
                </div>
              </div>
            </main>
          </div>
        )}
        {phase === 'notEye' && (
          <div className="pt-8" data-testid="notEye">
            <main className="flex flex-col relative w-full h-full bg-surface flex-grow">
              <div className="flex flex-col w-full px-margin pb-space-2xl space-y-space-lg">
                <div className="w-full bg-surface-container-lowest rounded-xl p-space-md shadow-md space-y-space-md">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-full bg-[#FEF3C7] text-[#B7791F] flex items-center justify-center shrink-0">
                      <Icon name="warning" className="text-xl" />
                    </div>
                    <div className="flex-1">
                      <div className="inline-flex px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B7791F] font-label-sm text-label-sm font-medium mb-1">
                        {t('Quality Notice')}
                      </div>
                      <h2 className="font-headline-sm text-headline-sm text-on-surface leading-snug">
                        {t('This doesn\'t look like the inner eyelid')}
                      </h2>
                    </div>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant" data-testid="errorText">
                    {notEyeMessage}
                  </p>
                  <div className="space-y-2 pt-1">
                    <p className="font-label-sm text-label-sm font-medium text-on-surface">
                      {t('Tips for an accurate screening:')}
                    </p>
                    <div className="grid grid-cols-1 gap-2">
                      <div className="flex items-center gap-2 text-on-surface-variant font-body-sm text-body-sm bg-surface-container-low/60 px-3 py-2 rounded-lg">
                        <Icon name="wb_sunny" className="text-secondary text-base" />
                        <span>
                          {t('Face natural daylight or bright indirect light')}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-on-surface-variant font-body-sm text-body-sm bg-surface-container-low/60 px-3 py-2 rounded-lg">
                        <Icon name="center_focus_strong" className="text-secondary text-base" />
                        <span>
                          {t('Hold phone steady 15–20 cm from eye')}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-on-surface-variant font-body-sm text-body-sm bg-surface-container-low/60 px-3 py-2 rounded-lg">
                        <Icon name="touch_app" className="text-secondary text-base" />
                        <span>
                          {t('Pull lower lid down until red mucosa shows')}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 pt-space-xs">
                    <button type="button" data-testid="retry" onClick={retry} className="w-full h-11 bg-primary-container text-on-primary rounded-lg font-label-md text-label-md font-semibold flex items-center justify-center gap-2 shadow-sm hover:bg-primary active:scale-[0.98] transition-all">
                      <Icon name="photo_camera" className="text-lg" />
                      <span>
                        {t('Try another photo')}
                      </span>
                    </button>
                    {' '}
                    <button type="button" onClick={retry} className="w-full h-11 bg-transparent text-primary-container rounded-lg font-label-md text-label-md font-semibold flex items-center justify-center gap-2 hover:bg-secondary-fixed/30 active:scale-[0.98] transition-all">
                      <Icon name="help_outline" className="text-lg" />
                      <span>
                        {t('Photo tips & positioning guide')}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </main>
          </div>
        )}
      </>
    );
  }

  if (!isDesktop && !phase) {
    return (
      <>
        <header className="fixed top-0 w-full z-50 bg-surface/85 backdrop-blur-xl shadow-[0_1px_8px_rgba(99,14,43,0.03)] pt-safe">
          <div className="h-16 px-space-sm flex items-center justify-between">
            <div className="flex items-center gap-space-xs">
              <button type="button" onClick={() => navigate(-1)} aria-label={t('Go back')} className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-surface-container-high transition-colors">
                <Icon name="arrow_back" className="text-on-surface text-[22px]" />
              </button>
              <h1 className="font-headline-sm text-headline-sm text-on-surface tracking-tight truncate max-w-[210px]">
                {t('New scan')}
              </h1>
            </div>
            <div className="flex items-center gap-space-sm pe-space-xs">
              <button type="button" onClick={() => toast(t("Pull the lower eyelid down gently and use bright, natural light."))} aria-label={t('Help')} className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-surface-container-high transition-colors">
                <Icon name="help_outline" className="text-on-surface-variant text-[22px]" />
              </button>
              <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center">
                <Icon name="person" className="text-on-primary text-[18px]" />
              </div>
            </div>
          </div>
        </header>
        <main className="flex flex-col relative w-full pt-16 pb-safe px-margin bg-surface flex-grow">
          <div className="flex flex-col w-full pb-8">
        <input accept="image/jpeg,image/png" aria-label={t('Upload conjunctival photo')} className="hidden" data-testid="file" type="file" ref={fileInput} onChange={pickFile} />
        {mockAllowed && photoUrl && (
          <div className="text-caption text-on-surface-variant" data-testid="mock">
            {t('Simulated result (mock mode only):')}{' '}
            <select value={mock} onChange={(e) => setMock(e.target.value)} className="rounded-lg bg-surface-container-low">
              {MOCK_RESULTS.map((value) => (
                <option key={value} value={value}>
                  {t(value || 'automatic')}
                </option>
              ))}
            </select>
          </div>
        )}
            <div className="flex flex-col w-full gap-space-md" id="scan-flow-container">
              <div className="flex items-center justify-between px-space-xs">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-secondary-container opacity-75" />
                    {' '}
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-secondary" />
                  </span>
                  {' '}
                  <span className="font-label-sm text-label-sm text-on-surface-variant font-medium">
                    {t(camera.active ? 'Camera on' : 'Camera ready')}
                  </span>
                </div>
              </div>
              <div className={cx('flex flex-col w-full gap-space-md transition-all duration-300', photoUrl && 'hidden')}>
                <div className="relative w-full rounded-xl overflow-hidden bg-surface-container-lowest shadow-sm flex flex-col items-center">
                  <div className="relative w-full aspect-[4/3] bg-tertiary-container overflow-hidden flex items-center justify-center" data-testid="camera">
        {camera.active && (
        <div className="absolute top-3 start-3 z-20 flex items-center gap-2">
        <button type="button" data-testid="flip" onClick={camera.flip} aria-label={t('Switch camera')} className="w-9 h-9 rounded-full bg-surface-container-lowest/85 backdrop-blur-md shadow-sm flex items-center justify-center text-on-surface">
        <Icon name="flip_camera_ios" className="text-[18px]" />
        </button>
        <button type="button" onClick={camera.stop} aria-label={t('Close camera')} className="w-9 h-9 rounded-full bg-surface-container-lowest/85 backdrop-blur-md shadow-sm flex items-center justify-center text-on-surface">
        <Icon name="close" className="text-[18px]" />
        </button>
        </div>
        )}
                    <video autoPlay muted playsInline data-testid="video" ref={camera.videoRef} className={cx('absolute inset-0 w-full h-full object-cover', !camera.active && 'hidden')} />
                    <div className="absolute inset-0 bg-gradient-to-t from-primary/80 via-transparent to-primary/40 pointer-events-none" />
                    <div className="relative z-10 w-4/5 max-w-[260px] aspect-[16/10] flex items-center justify-center pointer-events-none">
                      <svg className="w-full h-full text-secondary-fixed filter drop-shadow-[0_2px_8px_rgba(0,0,0,0.4)]" fill="none" stroke="currentColor" viewBox="0 0 240 150">
                        <path d="M 20 75 Q 120 15 220 75 Q 120 135 20 75 Z" strokeDasharray="6 4" strokeOpacity="0.75" strokeWidth="1.75" />
                        <path d="M 45 78 C 75 118, 165 118, 195 78 C 160 128, 80 128, 45 78 Z" fill="rgba(253, 120, 154, 0.22)" stroke="#fd789a" strokeWidth="2.5" />
                        <line stroke="#ffffff" strokeLinecap="round" strokeWidth="2" x1="120" x2="120" y1="88" y2="102" />
                        <line stroke="#ffffff" strokeLinecap="round" strokeWidth="2" x1="113" x2="127" y1="95" y2="95" />
                        <path d="M 85 85 L 85 77 L 93 77" stroke="#ffffff" strokeLinecap="round" strokeWidth="1.5" />
                        <path d="M 155 85 L 155 77 L 147 77" stroke="#ffffff" strokeLinecap="round" strokeWidth="1.5" />
                        <path d="M 85 112 L 85 120 L 93 120" stroke="#ffffff" strokeLinecap="round" strokeWidth="1.5" />
                        <path d="M 155 112 L 155 120 L 147 120" stroke="#ffffff" strokeLinecap="round" strokeWidth="1.5" />
                      </svg>
                      <div className="absolute bottom-2 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/80 backdrop-blur-md">
                        <Icon name="center_focus_strong" className="text-secondary-container text-[14px]" />
                        <span className="font-label-sm text-label-sm text-on-primary tracking-wide uppercase text-[10px]">
                          {t('Align the lower eyelid')}
                        </span>
                      </div>
                    </div>
                    <div className="absolute top-3 end-3 flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container-lowest/85 backdrop-blur-md shadow-sm">
                      <Icon name="wb_sunny" className="text-[15px] text-secondary" />
                      <span className="font-caption text-caption text-on-surface font-medium">
                        {t('Use bright, soft light')}
                      </span>
                    </div>
                  </div>
                  <div className="w-full p-space-md bg-surface-container-lowest flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-primary-fixed flex items-center justify-center shrink-0">
                      <Icon name="visibility" className="text-on-primary-fixed text-[20px]" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <p className="font-headline-sm text-headline-sm text-on-surface leading-snug">
                        {t('Capture Inner Eyelid')}
                      </p>
                      <p className="font-body-sm text-body-sm text-on-surface-variant truncate">
                        {t('Pull the lower eyelid down to show the pink inner side')}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col gap-2.5 w-full">
                  <div className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-container-lowest shadow-sm">
                    <div className="w-9 h-9 rounded-xl bg-surface-container-high flex items-center justify-center shrink-0 mt-0.5">
                      <Icon name="light_mode" className="text-primary text-[20px]" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <h2 className="font-label-md text-label-md text-on-surface font-semibold">
                        {t('Bright, natural light')}
                      </h2>
                      <p className="font-body-sm text-body-sm text-on-surface-variant">
                        {t('Facing a window is best; avoid direct camera flash or harsh directional shadows.')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-container-lowest shadow-sm">
                    <div className="w-9 h-9 rounded-xl bg-surface-container-high flex items-center justify-center shrink-0 mt-0.5">
                      <Icon name="pan_tool_alt" className="text-primary text-[20px]" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <h2 className="font-label-md text-label-md text-on-surface font-semibold">
                        {t('Pull lower eyelid down gently')}
                      </h2>
                      <p className="font-body-sm text-body-sm text-on-surface-variant">
                        {t('Rest a clean finger on the lower cheekbone to fully display the vascular pink bed.')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-container-lowest shadow-sm">
                    <div className="w-9 h-9 rounded-xl bg-surface-container-high flex items-center justify-center shrink-0 mt-0.5">
                      <Icon name="camera" className="text-primary text-[20px]" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <h2 className="font-label-md text-label-md text-on-surface font-semibold">
                        {t('Hold steady, in focus')}
                      </h2>
                      <p className="font-body-sm text-body-sm text-on-surface-variant">
                        {t('Keep phone camera ~15 cm away until capillaries appear crisp and blur-free.')}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col gap-3 pt-2 w-full">
                  <button type="button" data-testid={camera.active ? 'capture' : 'useCamera'} onClick={camera.active ? capture : camera.start} className="w-full h-[52px] rounded-xl bg-primary-container text-on-primary font-label-md text-label-md flex items-center justify-center gap-2.5 shadow-md active:scale-[0.98] transition-transform">
                    <Icon name="photo_camera" className="text-[22px]" />
                    <span className="font-semibold tracking-wide">
                      {t(camera.active ? 'Capture photo' : 'Take photo')}
                    </span>
                  </button>
                  {' '}
                  <button type="button" data-testid="browse" onClick={() => fileInput.current.click()} className="w-full h-[52px] rounded-xl bg-surface-container-lowest text-primary-container font-label-md text-label-md flex items-center justify-center gap-2.5 shadow-sm active:scale-[0.98] transition-transform">
                    <Icon name="photo_library" className="text-[22px]" />
                    <span className="font-semibold tracking-wide">
                      {t('Choose from gallery')}
                    </span>
                  </button>
                </div>
              </div>
              <div className={cx('flex flex-col w-full gap-space-md transition-all duration-300', !photoUrl && 'hidden')} data-testid="preview" ref={previewPanel}>
                <div className="rounded-xl overflow-hidden bg-surface-container-lowest shadow-md flex flex-col">
                  <div className="relative w-full aspect-square bg-surface-container-highest overflow-hidden">
                    <img alt={t("Selected photo")} className="w-full h-full object-cover" data-testid="previewImage" src={photoUrl || undefined} />
                  </div>
                  <div className="p-space-md flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="font-headline-sm text-headline-sm text-on-surface">
                        {t('Captured frame')}
                      </span>
                      {' '}
                    </div>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      {t('Check that the whole lower eyelid is in focus before you analyse.')}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-3 w-full">
                  <button type="button" data-testid="analyse" onClick={analyse} disabled={analysing} className="w-full h-[52px] rounded-xl bg-primary-container text-on-primary font-label-md text-label-md flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-transform">
                    <Icon name="query_stats" className="text-[20px]" />
                    <span className="font-semibold tracking-wide">
                      {t('Analyse photo')}
                    </span>
                  </button>
                  {' '}
                  <button type="button" data-testid="discard" onClick={() => setPhoto(null)} className="w-full h-[52px] rounded-xl bg-surface-container-lowest text-primary font-label-md text-label-md flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-transform">
                    <Icon name="refresh" className="text-[20px]" />
                    <span className="font-medium tracking-wide">
                      {t('Retake photo')}
                    </span>
                  </button>
                </div>
              </div>
              <div className="flex flex-col items-center justify-center gap-2 pt-2 px-space-sm text-center">
                <p className="font-caption text-caption text-on-surface-variant">
                  {t('JPEG or PNG · up to 5 MB')}
                </p>
                <div className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container-low max-w-full">
                  <Icon name="lock" className="text-primary text-[15px] shrink-0" />
                  <span className="font-caption text-caption text-on-surface-variant leading-snug truncate">
                    {t('Your photo is analysed and not stored.')}
                  </span>
                </div>
              </div>
            </div>
            {needsConsent && (
        <div className="fixed inset-0 z-50 bg-tertiary/60 backdrop-blur-sm flex flex-col justify-end transition-opacity duration-300" data-testid="consent" ref={consentPanel}>
              <div className="relative w-full max-w-lg mx-auto bg-surface-container-lowest rounded-t-[28px] p-space-lg shadow-2xl flex flex-col gap-space-md animate-in slide-in-from-bottom duration-300">
                <div className="w-12 h-1.5 bg-surface-container-highest rounded-full self-center -mt-2" />
                <div className="flex items-start justify-between gap-3 pt-1">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-primary-fixed flex items-center justify-center shrink-0">
                      <Icon name="verified_user" className="text-primary text-[24px]" />
                    </div>
                    <div className="flex flex-col">
                      <h2 className="font-headline-md text-headline-md text-on-surface">
                        {t('Before your first scan')}
                      </h2>
                      <span className="font-caption text-caption text-on-surface-variant">
                        {t('Screening safety & guidelines')}
                      </span>
                    </div>
                  </div>
                  <button type="button" onClick={() => navigate('/dashboard')} aria-label={t("Close")} className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high transition-colors">
                    <Icon name="close" className="text-[18px]" />
                  </button>
                </div>
                <div className="p-3.5 rounded-xl bg-surface-container-low flex flex-col gap-1.5">
                  <div className="flex items-center gap-1.5 text-secondary">
                    <Icon name="info" className="text-[18px]" />
                    <span className="font-label-sm text-label-sm font-semibold">
                      {t('Important Medical Notice')}
                    </span>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed" data-testid="disclaimerText" dir={text?.language === 'ar' ? 'rtl' : 'ltr'}>
                    {text?.text ?? t('Loading…')}
                  </p>
                </div>
                <label className="flex items-center gap-3 cursor-pointer select-none py-1 group">
                  <input className="sr-only" data-testid="consentBox" type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
                  <div className={`w-5 h-5 rounded ${checked ? 'bg-primary-container' : 'bg-surface-container-high'} flex items-center justify-center transition-colors`}>
                    <Icon name="check" className={cx('text-on-primary text-[16px]', !checked && 'hidden')} />
                  </div>
                  <span className="font-body-sm text-body-sm text-on-surface font-medium leading-tight">
                    {t('I have read and accept this disclaimer')}
                  </span>
                </label>
                <div className="flex flex-col gap-2 pt-1">
                  <button type="button" data-testid="agree" onClick={agree} disabled={!checked || !text || agreeing} className={cx('w-full h-[52px] rounded-xl bg-primary-container text-on-primary font-label-md text-label-md flex items-center justify-center gap-2 transition-all', (!checked || !text || agreeing) && 'opacity-50 cursor-not-allowed')}>
                    <span className="font-semibold tracking-wide">
                      {t('Agree and continue')}
                    </span>
                    {' '}
                    <Icon name="arrow_forward" className="text-[18px]" />
                  </button>
                  {' '}
                  <button type="button" data-testid="notNow" onClick={() => navigate('/dashboard')} className="w-full h-10 rounded-xl text-on-surface-variant font-label-md text-label-md flex items-center justify-center hover:bg-surface-container transition-colors">
                    {t('Not now')}
                  </button>
                </div>
              </div>
            </div>
        )}
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <div className={phase ? 'hidden' : undefined}>
        <div className="max-w-[1120px] mx-auto p-space-xl">
          <div className="flex flex-col w-full">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-space-md mb-space-xl">
              <div>
                <div className="flex items-center gap-space-xs text-secondary font-label-sm text-label-sm uppercase tracking-wider mb-space-xs">
                  <Icon name="biotech" className="text-[16px]" />
                  <span>{t('Photo screening')}</span>
                </div>
                <h1 className="font-headline-xl text-headline-xl text-on-surface tracking-tight">{t('New scan')}</h1>
                <p className="font-body-md text-body-md text-on-surface-variant mt-1">
                  {t('Upload a clear photo or use your camera to screen your inner lower eyelid.')}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-xl items-start">
              <div className="lg:col-span-7 flex flex-col gap-space-lg">
                <div className="bg-surface-container-lowest rounded-[16px] border border-outline-variant p-space-lg shadow-[0_4px_20px_-2px_rgba(99,14,43,0.04)] transition-all">
                  <div className="flex items-center justify-between mb-space-md">
                    <div className="flex items-center gap-space-sm">
                      <Icon name="file_upload" className="text-primary text-[20px]" />
                      <span className="font-headline-sm text-headline-sm text-on-surface">{t('Digital Image Ingestion')}</span>
                    </div>
                    <span className="font-label-sm text-label-sm text-secondary font-medium bg-primary-fixed/40 px-2.5 py-0.5 rounded-full">{t('JPEG or PNG')}</span>
                  </div>
                  <div className="relative group cursor-pointer border-2 border-dashed border-[#CBB5BC] hover:border-secondary transition-colors rounded-[16px] p-8 text-center bg-surface-container-lowest/50 hover:bg-surface-container-low/40 flex flex-col items-center justify-center" data-testid="drop" onClick={browse} onDragOver={(e) => e.preventDefault()} onDrop={drop}>
                    <input accept="image/jpeg,image/png" aria-label={t('Upload conjunctival photo')} className="hidden" data-testid="file" type="file" ref={fileInput} onChange={pickFile} />
                    <div className="w-16 h-16 rounded-full bg-[#F5E6EA] flex items-center justify-center text-primary-container mb-space-md group-hover:scale-105 transition-transform">
                      <Icon name="cloud_upload" className="text-[32px]" />
                    </div>
                    <h2 className="font-headline-sm text-headline-sm text-on-surface mb-1">{t('Drag a photo here or browse')}</h2>
                    <p className="font-body-sm text-body-sm text-on-surface-variant mb-space-lg">{t('JPEG or PNG · up to 5 MB')}</p>
                    <button className="inline-flex items-center gap-space-xs px-5 py-2.5 rounded-[10px] bg-surface-container-lowest border border-outline-variant hover:border-primary-container text-on-surface font-label-md text-label-md shadow-sm transition-all group-hover:shadow" data-testid="browse" type="button" onClick={(e) => { e.stopPropagation(); fileInput.current.click(); }}>
                      <Icon name="add_photo_alternate" className="text-[18px] text-secondary" />
                      <span>{t('Select photo')}</span>
                    </button>
                  </div>
                  <div className="relative my-space-lg flex items-center justify-center">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-outline-variant" />
                    </div>
                    <div className="relative bg-surface-container-lowest px-4">
                      <span className="font-caption text-caption text-on-surface-variant uppercase tracking-wider">{t('or direct stream')}</span>
                    </div>
                  </div>
                  <button className="w-full h-11 rounded-[10px] border-[1.5px] border-primary-container text-primary-container hover:bg-primary-fixed/30 active:scale-[0.98] transition-all flex items-center justify-center gap-space-sm font-label-md text-label-md font-medium" data-testid="useCamera" type="button" onClick={camera.start}>
                    <Icon name="videocam" className="text-[20px]" />
                    <span>{t('Use my camera')}</span>
                  </button>
                </div>
                <div className={cx('bg-surface-container-lowest rounded-[16px] border border-outline-variant p-5 shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05)]', !camera.active && 'hidden')} data-testid="camera" id="webcam-panel" ref={cameraPanel}>
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-space-sm">
                      <div className="w-2.5 h-2.5 rounded-full bg-[#1F7A4D] animate-ping" />
                      <h2 className="font-headline-sm text-headline-sm text-on-surface">{t('Live Camera Preview')}</h2>
                    </div>
                    <div className="flex items-center gap-space-sm">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E8F5E9] text-[#1F7A4D] font-label-sm text-label-sm font-medium">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#1F7A4D]" />
                        <span>{t('Camera on')}</span>
                      </div>
                      <button className="p-1.5 rounded-[8px] text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-colors" data-testid="flip" title={t('Switch camera')} type="button" onClick={camera.flip} aria-label={t('Switch camera')}>
                        <Icon name="flip_camera_ios" className="text-[20px]" />
                      </button>
                    </div>
                  </div>
                  <div className="relative w-full h-[360px] rounded-[16px] bg-tertiary overflow-hidden shadow-inner flex items-center justify-center select-none">
                    <video autoPlay className="absolute inset-0 w-full h-full object-cover" data-testid="video" muted playsInline ref={camera.videoRef} />
                    <div className="absolute top-3 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-black/60 text-white text-label-sm whitespace-nowrap">
                      {t('Gently pull down your lower eyelid')}
                    </div>
                    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[62%] h-[34%] border-2 border-dashed border-white/80 rounded-[50%] pointer-events-none" />
                  </div>
                  <div className="mt-4 pt-3 flex flex-col sm:flex-row items-center justify-between gap-space-md">
                    <button type="button" onClick={camera.stop} className="h-11 px-4 rounded-[10px] bg-surface-container text-label-md">
                      {t('Close camera')}
                    </button>
                    <button className="w-full sm:w-auto h-11 px-6 rounded-[10px] bg-primary-container hover:bg-[#4E0B22] text-on-primary font-label-md text-label-md font-semibold shadow-md active:scale-[0.98] transition-all flex items-center justify-center gap-2.5" data-testid="capture" type="button" onClick={capture}>
                      <Icon name="radio_button_checked" className="text-[20px] text-secondary-fixed" />
                      <span>{t('Capture Frame')}</span>
                    </button>
                  </div>
                </div>
                {photoUrl && (
                  <div className="bg-surface-container-lowest rounded-2xl p-6 shadow-sm flex flex-col gap-4" data-testid="preview" ref={previewPanel}>
                    <img alt={t('Selected photo')} className="w-full max-h-[360px] object-contain rounded-xl bg-surface-container-low" data-testid="previewImage" src={photoUrl} />
                    <div className="flex flex-wrap gap-3 justify-end">
                      <button className="h-11 px-5 rounded-[10px] bg-surface-container text-on-surface text-label-md" data-testid="discard" type="button" onClick={() => setPhoto(null)}>
                        {t('Choose another')}
                      </button>
                      <button className={cx('h-11 px-5 rounded-[10px] bg-primary-container text-on-primary text-label-md font-medium', 'disabled:opacity-60')} data-testid="analyse" type="button" onClick={analyse} disabled={analysing}>
                        {t('Analyse photo')}
                      </button>
                    </div>
                    {mockAllowed && (
                      <div className="text-caption text-on-surface-variant" data-testid="mock">
                        {t('Simulated result (mock mode only):')}{' '}
                        <select value={mock} onChange={(e) => setMock(e.target.value)} className="rounded-lg bg-surface-container-low">
                          {MOCK_RESULTS.map((value) => (
                            <option key={value} value={value}>
                              {t(value || 'automatic')}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div className="lg:col-span-5 flex flex-col gap-space-lg">
                <div className="bg-surface-container-lowest rounded-[16px] border border-outline-variant p-6 shadow-[0_4px_20px_-2px_rgba(99,14,43,0.04)]">
                  <div className="flex items-center justify-between mb-space-md">
                    <h2 className="font-headline-sm text-headline-sm text-on-surface">{t('How to take a good photo')}</h2>
                    <span className="font-label-sm text-label-sm text-on-surface-variant">{t('3 quick steps')}</span>
                  </div>
                  <div className="flex flex-col gap-space-md">
                    <div className="flex items-start gap-space-md p-space-sm rounded-[12px] bg-surface-container-low/60 hover:bg-surface-container-low transition-colors">
                      <div className="w-11 h-11 rounded-[10px] bg-primary-fixed flex items-center justify-center text-primary-container flex-shrink-0">
                        <Icon name="wb_sunny" className="text-[22px]" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-label-sm text-label-sm text-secondary font-semibold uppercase">{t('Step 1')}</span>
                          <span className="text-outline-variant">•</span>
                          <h3 className="font-label-md text-label-md font-semibold text-on-surface">{t('Use bright, natural light')}</h3>
                        </div>
                        <p className="font-body-sm text-body-sm text-on-surface-variant mt-1 leading-relaxed">
                          {t('Find balanced, indirect light. Avoid direct phone flash or harsh shadows across the eye.')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-space-md p-space-sm rounded-[12px] bg-surface-container-low/60 hover:bg-surface-container-low transition-colors">
                      <div className="w-11 h-11 rounded-[10px] bg-primary-fixed flex items-center justify-center text-primary-container flex-shrink-0">
                        <Icon name="pan_tool_alt" className="text-[22px]" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-label-sm text-label-sm text-secondary font-semibold uppercase">{t('Step 2')}</span>
                          <span className="text-outline-variant">•</span>
                          <h3 className="font-label-md text-label-md font-semibold text-on-surface">{t('Pull the lower eyelid down gently')}</h3>
                        </div>
                        <p className="font-body-sm text-body-sm text-on-surface-variant mt-1 leading-relaxed">
                          {t('Place a clean index finger on the cheekbone and gently expose the inner pink conjunctiva.')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-space-md p-space-sm rounded-[12px] bg-surface-container-low/60 hover:bg-surface-container-low transition-colors">
                      <div className="w-11 h-11 rounded-[10px] bg-primary-fixed flex items-center justify-center text-primary-container flex-shrink-0">
                        <Icon name="center_focus_strong" className="text-[22px]" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-label-sm text-label-sm text-secondary font-semibold uppercase">{t('Step 3')}</span>
                          <span className="text-outline-variant">•</span>
                          <h3 className="font-label-md text-label-md font-semibold text-on-surface">{t('Keep tissue in frame & focus')}</h3>
                        </div>
                        <p className="font-body-sm text-body-sm text-on-surface-variant mt-1 leading-relaxed">
                          {t('Hold camera 10–15 cm away until the guide aligns with your mucosal tissue.')}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-space-lg rounded-[12px] bg-surface-container-low border border-outline-variant p-4 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-full bg-primary-fixed flex items-center justify-center text-primary-container flex-shrink-0 mt-0.5">
                      <Icon name="lock" className="text-[18px]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="font-label-md text-label-md font-semibold text-on-surface block">{t('Your privacy is protected')}</span>
                      <p className="font-caption text-caption text-on-surface-variant mt-1 leading-normal">
                        {t('Your photo is analysed and not stored. Only the result is saved to your history.')}
                      </p>
                    </div>
                  </div>
                </div>
                {needsConsent && (
                  <div className="bg-surface-container-lowest rounded-[16px] border-2 border-primary-container shadow-[0_20px_32px_-4px_rgba(99,14,43,0.12),0_8px_16px_-2px_rgba(0,0,0,0.06)] p-6 relative overflow-hidden" data-testid="consent" ref={consentPanel}>
                    <div className="absolute top-0 inset-x-0 h-1.5 bg-primary-container" />
                    <div className="flex items-center justify-between mb-space-sm pt-1">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-fixed text-on-primary-fixed font-label-sm text-label-sm font-semibold">
                        <Icon name="verified_user" className="text-[14px]" />
                        <span>{t('Required before your first scan')}</span>
                      </span>
                    </div>
                    <div className="flex items-center gap-3 mt-space-sm mb-space-sm">
                      <div className="w-10 h-10 rounded-full bg-[#F5E6EA] flex items-center justify-center text-primary-container flex-shrink-0">
                        <Icon name="info" className="text-[22px]" />
                      </div>
                      <h2 className="font-headline-md text-headline-md text-on-surface">{t('Before your first scan')}</h2>
                    </div>
                    <div className="rounded-[10px] bg-[#F6F3F4] border border-outline-variant p-4 text-sm text-on-surface leading-relaxed mb- space-md font-body-sm">
                      <p className="text-on-surface font-normal" data-testid="disclaimerText" dir={text?.language === 'ar' ? 'rtl' : 'ltr'}>
                        {text?.text ?? t('Loading…')}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 my-space-md select-none">
                      <label className="relative flex items-center cursor-pointer gap-3">
                        <input className="sr-only peer" data-testid="consentBox" id="consent-check" type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
                        <div className="w-5 h-5 rounded-[4px] border-[1.5px] border-outline-variant peer-checked:bg-primary-container peer-checked:border-primary-container flex items-center justify-center transition-colors">
                          <Icon name="check" className={cx('text-white text-[16px] font-bold', !checked && 'opacity-0')} />
                        </div>
                        <span className="font-label-md text-label-md text-on-surface font-medium">{t('I have read and accept this disclaimer')}</span>
                      </label>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-outline-variant mt-2">
                      <button className="text-on-surface-variant hover:text-on-surface font-label-md text-label-md font-medium px-2 py-1 transition-colors" data-testid="notNow" type="button" onClick={() => navigate('/dashboard')}>
                        {t('Not now')}
                      </button>
                      <button className={cx('h-11 px-6 rounded-[10px] bg-primary-container hover:bg-[#4E0B22] text-on-primary font-label-md text-label-md font-medium shadow-sm active:scale-[0.98] transition-all flex items-center gap-2', (!checked || !text || agreeing) && 'opacity-50')} data-testid="agree" type="button" onClick={agree} disabled={!checked || !text || agreeing}>
                        <span>{t('Agree and continue')}</span>
                        <Icon name="arrow_forward" className="text-[18px]" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
      {phase && (
        <div className="max-w-[1120px] mx-auto p-space-xl">
          <div className="flex flex-col w-full relative">
            <div className="absolute -top-12 start-1/4 w-96 h-96 bg-primary-fixed-dim/20 rounded-full blur-3xl pointer-events-none -z-10" />
            <div className="absolute top-1/3 end-1/4 w-80 h-80 bg-secondary-fixed/25 rounded-full blur-3xl pointer-events-none -z-10" />
            <div className="w-full flex flex-col items-center py-space-sm">
              {phase === 'working' && (
                <section className="w-full max-w-[560px] bg-surface-container-lowest rounded-xl shadow-2xl p-space-xl relative overflow-hidden transition-all duration-300" data-testid="working">
                  <div className="absolute top-0 start-0 end-0 h-1 bg-gradient-to-r from-secondary-fixed via-primary-container to-secondary-container" />
                  <div className="relative w-[340px] h-[190px] mx-auto rounded-xl overflow-hidden bg-tertiary shadow-md">
                    <img className="w-full h-full object-cover select-none pointer-events-none" data-testid="photo" src={photoUrl} />
                    <div className="absolute inset-0 bg-gradient-to-t from-primary/40 via-transparent to-primary/20 pointer-events-none" />
                    <div className="absolute inset-x-0 h-14 bg-gradient-to-b from-transparent via-secondary-container/45 to-primary-container/70 shadow-[0_0_18px_rgba(253,120,154,0.7)] pointer-events-none animate-[scan_2.8s_ease-in-out_infinite]">
                      <div className="w-full h-[2px] bg-secondary-fixed shadow-[0_0_8px_#ffffff]" />
                    </div>
                  </div>
                  <div className="text-center mt-5">
                    <h2 className="font-headline-md text-headline-md text-on-surface tracking-tight">{t('Analysing your photo…')}</h2>
                    <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">{t('This usually takes a few seconds.')}</p>
                  </div>
                  <div className="mt-6 space-y-4">
                    <div className="flex items-start gap-space-sm p-space-sm rounded-lg bg-surface-container-low transition-colors">
                      <div className="w-6 h-6 rounded-full bg-[#1F7A4D] flex items-center justify-center flex-shrink-0 text-surface-container-lowest mt-0.5 shadow-sm">
                        <Icon name="check" className="text-[16px]" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-body-md text-body-md font-semibold text-on-surface leading-tight">{t('Checking the photo shows the inner eyelid')}</span>
                      </div>
                    </div>
                    <div className="flex items-start gap-space-sm p-space-sm rounded-lg bg-primary-fixed/30 transition-colors relative overflow-hidden">
                      <div className="absolute start-0 top-0 bottom-0 w-1 bg-primary-container" />
                      <div className="w-6 h-6 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <svg className="animate-spin w-5 h-5 text-primary-container" fill="none" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3.5" />
                          <path className="opacity-95" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" fill="currentColor" />
                        </svg>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-body-md text-body-md font-semibold text-primary-container leading-tight">{t('Looking for signs of anemia')}</span>
                        <span className="font-caption text-caption text-on-surface-variant mt-0.5">{t('Estimating signs of anemia')}</span>
                        <div className="w-full bg-surface-container h-1.5 rounded-full mt-2.5 overflow-hidden">
                          <div className="bg-primary-container h-full rounded-full transition-all duration-700 ease-out animate-[pulse_1.8s_ease-in-out_infinite]" style={{ width: '64%' }} />
                        </div>
                      </div>
                    </div>
                    <div className="flex items-start gap-space-sm p-space-sm rounded-lg bg-surface-container-low/50 opacity-60">
                      <div className="w-6 h-6 rounded-full bg-surface-container-highest flex items-center justify-center flex-shrink-0 mt-0.5 text-on-surface-variant">
                        <span className="w-2 h-2 rounded-full bg-outline" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-body-md text-body-md font-semibold text-on-surface-variant leading-tight">{t('Saving your result')}</span>
                        <span className="font-caption text-caption text-on-surface-variant mt-0.5">{t('It will appear in your history')}</span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-space-lg flex flex-col items-center">
                    <div className="flex items-center gap-1.5 mt-space-md text-on-surface-variant">
                      <Icon name="lock" className="text-[15px] text-outline" />
                      <span className="font-caption text-caption tracking-tight">{t('Your photo is not stored')}</span>
                    </div>
                  </div>
                </section>
              )}
              {phase === 'notEye' && (
                <section className="w-full max-w-[480px] bg-surface-container-lowest rounded-xl shadow-lg p-space-lg relative overflow-hidden transition-all duration-300" data-testid="notEye">
                  <div className="absolute top-0 start-0 end-0 h-1 bg-[#FEF3C7]" />
                  <div className="flex items-start gap-space-md">
                    <div className="w-11 h-11 rounded-xl bg-[#FEF9E7] flex items-center justify-center flex-shrink-0 text-[#B7791F] shadow-sm">
                      <Icon name="warning" className="text-[24px]" style={{ fontVariationSettings: '\'FILL\' 1' }} />
                    </div>
                    <div className="flex flex-col min-w-0 flex-1">
                      <div className="flex items-center gap-space-xs">
                        <span className="font-label-sm text-label-sm font-semibold text-[#B7791F] uppercase tracking-wider">{t('Quality Notice')}</span>
                      </div>
                      <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold tracking-tight mt-0.5">{t("This doesn't look like the inner eyelid")}</h3>
                    </div>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant mt-space-md leading-relaxed" data-testid="errorText">{notEyeMessage}</p>
                  <div className="p-space-md rounded-lg bg-surface mt-space-md text-on-surface">
                    <span className="font-label-sm text-label-sm font-semibold text-on-surface block mb-space-xs">{t('Recommendations for accurate capture:')}</span>
                    <ul className="space-y-2 font-body-sm text-body-sm text-on-surface-variant">
                      <li className="flex items-start gap-space-xs">
                        <Icon name="check_circle" className="text-secondary text-[18px] flex-shrink-0 mt-0.5" />
                        <span>{t('Pull the lower eyelid down gently to expose the inner pink mucosa.')}</span>
                      </li>
                      <li className="flex items-start gap-space-xs">
                        <Icon name="check_circle" className="text-secondary text-[18px] flex-shrink-0 mt-0.5" />
                        <span>{t('Use good, indirect lighting without direct camera flash.')}</span>
                      </li>
                      <li className="flex items-start gap-space-xs">
                        <Icon name="check_circle" className="text-secondary text-[18px] flex-shrink-0 mt-0.5" />
                        <span>{t('Ensure your camera is 10–15 cm from your eye and focused.')}</span>
                      </li>
                    </ul>
                  </div>
                  <div className="mt-space-lg flex items-center justify-end gap-space-sm">
                    <button className="h-[44px] px-5 rounded-[10px] font-label-md text-label-md font-medium text-primary-container bg-surface-container-low hover:bg-secondary-fixed transition-colors flex items-center gap-1.5" data-testid="tips" type="button" onClick={() => setPhase(null)}>
                      <Icon name="help_outline" className="text-[18px]" />
                      <span>{t('See photo tips')}</span>
                    </button>
                    <button className="h-[44px] px-5 rounded-[10px] font-label-md text-label-md font-medium text-on-primary bg-primary-container hover:bg-[#4E0B22] active:scale-[0.98] transition-all flex items-center gap-1.5 shadow-sm" data-testid="retry" type="button" onClick={retry}>
                      <Icon name="photo_camera" className="text-[18px]" />
                      <span>{t('Try another photo')}</span>
                    </button>
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
