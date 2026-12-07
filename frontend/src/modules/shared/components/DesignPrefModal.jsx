import { useCallback, useRef } from "react";
import { Modal } from "antd";
import DesignPrefSections from "./DesignPrefSections";

/**
 * The Additional Inputs dialog: the antd modal around `DesignPrefSections`.
 *
 * Closing it by the X, the Escape key or a click on the backdrop closes it straight away when nothing was
 * changed, and asks "Do you want to save the changes?" when the dialog holds changes that were not saved.
 * The dialog itself reports whether it holds such changes.
 */
const DesignPrefModal = ({ open, isMobile = false, ...sectionProps }) => {
  const { isInputLocked, setDesignPrefModalStatus, setConfirmationModal } = sectionProps;
  const dirtyRef = useRef(false);
  const onDirtyChange = useCallback((dirty) => {
    dirtyRef.current = dirty;
  }, []);

  const requestClose = () => {
    if (isInputLocked || !dirtyRef.current) {
      setDesignPrefModalStatus(false);
    } else {
      setConfirmationModal(true);
    }
  };

  return (
    <Modal
      title="Additional Inputs"
      open={open}
      onCancel={requestClose}
      footer={null}
      minWidth={isMobile ? undefined : 1200}
      width={isMobile ? "100%" : 1400}
      maxHeight={isMobile ? "100%" : 1200}
      className="[&_.ant-modal-header]:bg-transparent [&_.ant-modal-close]:right-4"
    >
      <DesignPrefSections {...sectionProps} onDirtyChange={onDirtyChange} />
    </Modal>
  );
};

export default DesignPrefModal;
