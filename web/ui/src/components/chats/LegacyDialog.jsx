import LegacyModal from "../projects/LegacyModal.jsx";
export const CloseButton = ({ children = "Cancel", onClick }) => <button type="button" className="button secondary" data-action="close-modal" onClick={onClick}>{children}</button>;
export default LegacyModal;
