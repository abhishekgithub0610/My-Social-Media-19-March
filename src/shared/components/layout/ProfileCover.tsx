"use client";

import { useRef } from "react";
import { BsCameraFill } from "react-icons/bs";
import { profileCoverStyle } from "./profileCoverStyle";
import { useProfileCover } from "@/features/profile/hooks/useProfileCover";

export default function ProfileCover({ id, owner }: { id: string; owner: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const { saved, draft, setDraft, prepare, save, cancel } = useProfileCover(id, owner);
  const editing = draft !== undefined;
  const cover = owner ? (editing ? draft : saved.data) : null;
  const busy = prepare.isPending || save.isPending;
  const choose = () => input.current?.click();

  return (
    <>
      {owner && (
        <>
          <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp"
            aria-label="Choose cover photo" onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) {
                save.reset();
                prepare.mutate(file);
              }
            }} />
          {editing && (
            <fieldset disabled={busy} className="p-3">
              <legend className="h6">{draft ? "Position cover photo" : "Restore the default cover?"}</legend>
              {draft && (
                <>
                  <p className="small mb-2">Adjust how the photo is cropped to fit the cover.</p>
                  <div className="d-flex flex-wrap gap-3 mb-3">
                    {(["x", "y"] as const).map(axis => (
                      <label key={axis} className="flex-fill small">
                        {axis === "x" ? "Horizontal" : "Vertical"}
                        <input type="range" className="form-range" min="0" max="100" value={draft[axis]}
                          onChange={event => setDraft({ ...draft, [axis]: event.target.valueAsNumber })} />
                      </label>
                    ))}
                  </div>
                </>
              )}
              <div className="d-flex gap-2 flex-wrap align-items-center">
                {draft && <button type="button" className="btn btn-light btn-sm" onClick={choose}>Replace photo</button>}
                {saved.data && draft && <button type="button" className="btn btn-link text-danger btn-sm"
                  onClick={() => setDraft(null)}>Remove photo</button>}
                <button type="button" className="btn btn-light btn-sm ms-auto" onClick={cancel}>Cancel</button>
                <button type="button" className="btn btn-primary btn-sm" disabled={draft === saved.data}
                  onClick={() => save.mutate(draft)}>{save.isPending ? "Saving…" : "Save changes"}</button>
              </div>
            </fieldset>
          )}
          {prepare.isPending && <div role="status" className="p-2">Preparing photo…</div>}
          {prepare.isError && <div className="p-2 text-danger" role="alert">
            {prepare.error instanceof DOMException ? "Couldn’t read this photo. Choose another image." : prepare.error.message}
          </div>}
          {save.isError && <div className="p-2 text-danger" role="alert">Couldn’t save your cover. Please try again.</div>}
        </>
      )}
      <div className="h-200px rounded-top position-relative" style={profileCoverStyle(cover)}>
        {owner && !editing && !saved.isPending && (
          <button type="button" className="btn btn-light btn-sm shadow-sm position-absolute top-0 end-0 m-3"
            disabled={busy} onClick={() => {
              if (saved.isError) void saved.refetch();
              else if (saved.data) setDraft(saved.data);
              else choose();
            }}>
            <BsCameraFill className="me-2" aria-hidden="true" />
            {saved.isError ? "Retry loading cover" : saved.data ? "Edit cover photo" : "Add cover photo"}
          </button>
        )}
      </div>
    </>
  );
}
