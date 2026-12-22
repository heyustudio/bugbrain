import { ReactNode, useEffect, useRef } from 'react';
import { Round } from './Controls';

type Props = {
  title: string;
  children: ReactNode;
  onClose: () => void;
  className?: string;
  cover?: ReactNode;
  closeLabel?: string;
};

export function Dialog({ title, children, onClose, className = '', cover, closeLabel = 'Close' }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.focus({ preventScroll: true });
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} aria-label={title} className={className}
      onCancel={e => { e.preventDefault(); onClose(); }}
      onClick={e => { if (e.target === ref.current) onClose(); }}>
      <div className="dialog-content">
        <Round className="dismiss" icon="close" label={closeLabel} onClick={onClose}/>
        {cover}
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
