import { useEffect, useRef, useState } from "react";
import { cropProfilePhoto } from "../../../../dist/features/profile-crop.js";
import { allowedPhotoFile } from "../../../../dist/features/profile.js";
import { currentPlan } from "../../../../dist/features/plans.js";
import {
  PROJECT_COLORS,
  PROJECT_ICONS,
  projectIcon,
  projectTeammates,
} from "../../../../dist/features/project-create-data.js";
import { projectIconLabel, projectIconSvg } from "../../../../dist/features/project-icons.js";
import { getWorkspace } from "../../core/workspace.js";
import { saveNewProject } from "../../pages/projects/projectsModel.js";
import { markupNodes } from "./markup.js";
import LegacyModal from "./LegacyModal.jsx";

/** Create-project form, the same markup and classes as legacy project-create.js, inside the shell's #modal.
 * @param {object} props onClose runs when the dialog closes; onCreated receives the saved project.
 * @returns {JSX.Element} Dialog. */
export default function CreateProjectDialog({ onClose, onCreated }) {
  const owner = useRef({});
  const errorRef = useRef(null);
  const alive = useRef(false);
  const [{ plan, teammates }] = useState(() => {
    const current = currentPlan();
    return { plan: current, teammates: current.invitations ? projectTeammates(getWorkspace()) : [] };
  });
  const [iconId, setIconId] = useState(PROJECT_ICONS[0]);
  const [color, setColor] = useState(PROJECT_COLORS[0]);
  const [photo, setPhoto] = useState(null);
  const [cropping, setCropping] = useState(false);
  const [picked, setPicked] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  /** Crops an upload with the shared profile cropper and keeps the bounded JPEG result.
   * @param {React.ChangeEvent<HTMLInputElement>} event File input change. */
  async function uploadPhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || cropping) return;
    if (!allowedPhotoFile(file)) {
      setError("Choose a JPEG, PNG or WebP image up to 8 MB.");
      return;
    }
    setCropping(true);
    try {
      const result = await cropProfilePhoto(file, { title: "Adjust project icon" });
      if (alive.current && result) {
        setPhoto(result);
        setError("");
      }
    } catch (reason) {
      if (alive.current) setError(reason?.message || "This image could not be processed.");
    } finally {
      if (alive.current) setCropping(false);
    }
  }

  /** Saves the project or shows the legacy validation or storage message.
   * @param {React.FormEvent<HTMLFormElement>} event Submit. */
  function submit(event) {
    event.preventDefault();
    if (cropping) return;
    const form = event.currentTarget;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    const data = new FormData(form);
    try {
      const project = saveNewProject(
        {
          name: data.get("name"),
          description: data.get("description"),
          members: picked.map((index) => teammates[index]),
          emails: data.get("emails") ?? "",
          icon: iconId,
          color,
          iconPhoto: photo,
        },
        owner.current,
      );
      onCreated(project);
    } catch (reason) {
      setError(reason.message);
    }
  }

  /** Toggles a teammate in the invitation list.
   * @param {number} index Teammate index. */
  function togglePick(index) {
    setPicked((current) => (current.includes(index) ? current.filter((i) => i !== index) : [...current, index]));
  }

  return (
    <LegacyModal title="Create project" className="project-create-dialog" onClose={onClose}>
      <form id="project-form" className="project-create-form" onSubmit={submit}>
        <section aria-labelledby="project-create-details">
          <h3 id="project-create-details">Project</h3>
          <div className="project-create-identity">
            <span id="project-create-preview">{markupNodes(projectIcon({ icon: iconId, color, iconPhoto: photo }))}</span>
            <details className="project-icon-picker">
              <summary>Choose icon</summary>
              <div className="project-icon-options">
                <div className="project-icon-grid" role="group" aria-label="Project symbol">
                  {PROJECT_ICONS.map((glyph, index) => {
                    const label = projectIconLabel(glyph);
                    return (
                      <button
                        key={glyph}
                        type="button"
                        data-project-icon={index}
                        aria-label={label}
                        title={label}
                        aria-pressed={!photo && glyph === iconId}
                        onClick={() => {
                          setIconId(glyph);
                          setPhoto(null);
                        }}
                      >
                        {markupNodes(projectIconSvg(glyph))}
                      </button>
                    );
                  })}
                </div>
                <div className="project-color-grid" role="group" aria-label="Project color">
                  {PROJECT_COLORS.map((name) => (
                    <button
                      key={name}
                      type="button"
                      className={name}
                      data-project-color={name}
                      aria-label={name}
                      aria-pressed={name === color}
                      onClick={() => setColor(name)}
                    >
                      <span aria-hidden="true"></span>
                    </button>
                  ))}
                </div>
              </div>
            </details>
            <label className="button secondary project-image-upload">
              Upload image
              <input
                type="file"
                id="project-icon-file"
                accept="image/jpeg,image/png,image/webp"
                aria-label="Upload project image"
                onChange={uploadPhoto}
              />
            </label>
            <button type="button" id="project-remove-photo" className="text-link" hidden={!photo} onClick={() => setPhoto(null)}>
              Remove photo
            </button>
          </div>
          <label>
            Project name
            <input name="name" required maxLength={80} autoComplete="off" placeholder="e.g. Website launch" />
          </label>
          <label>
            Description <span className="muted">(optional)</span>
            <textarea name="description" maxLength={240} rows={2} placeholder="What will your team work on?"></textarea>
          </label>
        </section>

        {!plan.invitations ? (
          <p className="project-create-help">
            Guest mode stays on this device only. Create a free account to invite teammates (up to 5 people per project).
          </p>
        ) : (
          <section aria-labelledby="project-create-people">
            <h3 id="project-create-people">
              People <span className="muted">(optional)</span>
            </h3>
            {teammates.length ? (
              <fieldset className="project-teammate-picker">
                <legend>Add workspace teammates</legend>
                {teammates.map((name, index) => (
                  <label key={name}>
                    <input type="checkbox" name="teammate" value={index} checked={picked.includes(index)} onChange={() => togglePick(index)} />
                    <span>{name}</span>
                  </label>
                ))}
              </fieldset>
            ) : (
              <p className="project-create-help">You can invite teammates to your project later.</p>
            )}
            <label>
              Invite by email
              <textarea
                name="emails"
                rows={2}
                maxLength={6000}
                spellCheck={false}
                autoComplete="off"
                placeholder="teammate@example.com, another@example.com"
                aria-describedby="project-email-help"
              ></textarea>
            </label>
            <p className="project-create-help" id="project-email-help">
              Separate addresses with commas. Invitations count toward the project member limit.
            </p>
            <p className="project-pending-notice">Email invitations are saved as pending in this local preview; delivery is not connected.</p>
          </section>
        )}

        <p id="project-create-error" role="alert" tabIndex="-1" ref={errorRef}>{error}</p>
        <div className="modal-actions">
          <button type="button" className="button secondary" id="project-create-cancel" onClick={() => document.getElementById("modal")?.close()}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={cropping}>
            Create project
          </button>
        </div>
      </form>
    </LegacyModal>
  );
}
