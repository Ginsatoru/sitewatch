import Modal from './Modal';
import { Button } from './ui';

export default function Confirm({ title, text, action = 'Delete', onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={onClose} width="max-w-sm">
      <p className="text-muted">{text}</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="danger" onClick={() => { onConfirm(); onClose(); }}>{action}</Button>
      </div>
    </Modal>
  );
}
