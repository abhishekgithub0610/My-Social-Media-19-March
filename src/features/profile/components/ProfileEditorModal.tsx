"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Modal } from "react-bootstrap";

type Props = {
  titleId: string;
  dirty: boolean;
  saving: boolean;
  onClose: () => void;
  onEntered?: () => void;
  children: (requestClose: () => void) => ReactNode;
};

export default function ProfileEditorModal({ titleId, dirty, saving, onClose, onEntered, children }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [previousFocus, setPreviousFocus] = useState<HTMLElement | null>(null);
  const keepEditingButton = useRef<HTMLButtonElement>(null);
  const discardTitleId = `${titleId}-discard`;

  useEffect(() => {
    if (confirming) {
      keepEditingButton.current?.focus();
    } else {
      previousFocus?.focus();
    }
  }, [confirming, previousFocus]);

  function requestClose() {
    if (saving) return;
    if (!dirty) {
      onClose();
      return;
    }

    setPreviousFocus(document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setConfirming(true);
  }

  function keepEditing() {
    setConfirming(false);
  }

  return (
    <Modal
      show
      onEntered={onEntered}
      onHide={confirming ? keepEditing : requestClose}
      backdrop={saving || confirming ? "static" : true}
      keyboard={!saving}
      aria-labelledby={confirming ? discardTitleId : titleId}
    >
      <div hidden={confirming}>{children(requestClose)}</div>
      {confirming && (
        <>
          <Modal.Header>
            <Modal.Title id={discardTitleId}>Discard unsaved changes?</Modal.Title>
          </Modal.Header>
          <Modal.Body>Your edits will be lost if you discard them.</Modal.Body>
          <Modal.Footer>
            <Button ref={keepEditingButton} variant="light" onClick={keepEditing}>Keep editing</Button>
            <Button variant="danger" onClick={onClose}>Discard changes</Button>
          </Modal.Footer>
        </>
      )}
    </Modal>
  );
}
