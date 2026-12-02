import { useEffect, useRef, useState } from 'react';
import { useToast } from '../components/Toasts.jsx';
import { useMounted } from './useMounted.js';
import { t } from '../i18n/index.jsx';

/** The device camera, shown in the <video> that receives `videoRef`. */
export function useCamera() {
  const videoRef = useRef(null);
  const stream = useRef(null);
  const facing = useRef('environment');
  const mounted = useMounted();
  const [active, setActive] = useState(false);
  const toast = useToast();

  const release = () => {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  };

  const stop = () => {
    release();
    setActive(false);
  };

  // Turn the camera off when the page closes.
  useEffect(() => release, []);

  const start = async () => {
    stop();
    if (!navigator.mediaDevices?.getUserMedia) {
      toast(t('The camera needs http://localhost or HTTPS. Upload a photo instead.'), 'error');
      return;
    }
    try {
      const opened = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing.current, width: { ideal: 1600 } }, audio: false });
      if (!mounted.current) {
        opened.getTracks().forEach((track) => track.stop());
        return;
      }
      release();
      stream.current = opened;
      videoRef.current.srcObject = opened;
      setActive(true);
    } catch {
      toast(t('Could not open the camera. Allow access or upload a photo.'), 'error');
    }
  };

  const flip = () => {
    facing.current = facing.current === 'environment' ? 'user' : 'environment';
    return start();
  };

  return { videoRef, active, start, stop, flip };
}
