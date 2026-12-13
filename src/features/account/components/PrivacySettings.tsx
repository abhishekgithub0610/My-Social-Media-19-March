"use client";

import { useState } from "react";
import { useAuthRedirect } from "../hooks/useAuthRedirect";
import { useProfilePrivacy } from "../hooks/useProfilePrivacy";
import type { Privacy } from "../services/profilePrivacy";

const fields = [
  ["posts", "Posts", "Individual posts can have a more private audience."],
  ["followers", "Followers", "People who follow you."],
  ["following", "Following", "People you follow."],
] as const;

export default function PrivacySettings() {
  useAuthRedirect();
  const { id, settings, save } = useProfilePrivacy();
  const [draft, setDraft] = useState<{ owner: string; values: Privacy }>();
  if (!id) return null;
  const values = draft?.owner === id ? draft.values : settings.data;
  const changed = fields.some(([key]) => values?.[key] !== settings.data?.[key]);

  return (
    <section className="card card-body" aria-labelledby="privacy-title">
      <h1 className="h5" id="privacy-title">Privacy</h1>
      <p>Choose who can see each list and its count on your profile. All three start as Only me.</p>
      <p className="small text-body-secondary">Friends are people you follow who also follow you. Public means anyone.</p>
      {settings.isPending && <p role="status">Loading privacy settings…</p>}
      {settings.isError && <p role="alert">Couldn’t load settings.{" "}
        <button className="btn btn-link p-0" onClick={() => settings.refetch()}>Try again</button>
      </p>}
      {values && <form onSubmit={event => {
        event.preventDefault();
        if (changed && !save.isPending) save.mutate(values, { onSuccess: () => setDraft(undefined) });
      }}>
        {fields.map(([key, label, hint]) => (
          <div key={key} className="border-top py-3 d-flex gap-2 flex-wrap align-items-center justify-content-between">
            <div>
              <label className="fw-semibold text-body" htmlFor={key}>{label}</label>
              <div id={key + "-hint"} className="small text-body-secondary">{hint}</div>
            </div>
            <select className="form-select w-auto" id={key} aria-describedby={key + "-hint"}
              disabled={save.isPending} value={values[key]} onChange={event => {
                save.reset();
                setDraft({ owner: id, values: { ...values, [key]: event.target.value } });
              }}>
              <option value="onlyMe">Only me</option>
              <option value="friends">Friends</option>
              <option value="public">Public</option>
            </select>
          </div>
        ))}
        <div className="border-top pt-3 d-flex align-items-center justify-content-end gap-3">
          {save.isError && <span role="alert">Couldn’t save. Please try again.</span>}
          {save.isSuccess && <span role="status">Privacy settings saved.</span>}
          <button className="btn btn-primary" disabled={!changed || save.isPending || settings.isError}>
            {save.isPending ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>}
    </section>
  );
}
