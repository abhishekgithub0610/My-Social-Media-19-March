"use client";

import { isAxiosError } from "axios";
import { Modal } from "react-bootstrap";
import { useDeleteBlog } from "../hooks/useBlogs";

export default function BlogDeleteDialog({
  id, title, onClose, onDeleted,
}: {
  id: string;
  title: string;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const remove = useDeleteBlog(id);
  const pending = remove.isPending || remove.isSuccess;
  const status = isAxiosError(remove.error) ? remove.error.response?.status : undefined;

  function close() {
    if (!pending) onClose();
  }

  return (
    <Modal show onHide={close} aria-labelledby="delete-blog-title">
      <Modal.Header closeButton={!pending}><Modal.Title id="delete-blog-title">Delete blog?</Modal.Title></Modal.Header>
      <Modal.Body>
        <p className="mb-0">Permanently delete “{title}”?</p>
        {remove.isError && (
          <div className="alert alert-danger mt-3 mb-0" role="alert">
            {status === 403 ? "Only admins can delete blogs."
              : status === 404 ? "This blog could not be found."
              : status === 409 ? "The blog changed. Reload it before deleting."
              : "Could not delete the blog. Try again."}
          </div>
        )}
      </Modal.Body>
      <Modal.Footer>
        <button type="button" className="btn btn-secondary" disabled={pending} onClick={close}>Cancel</button>
        <button type="button" className="btn btn-danger" disabled={pending}
          onClick={() => remove.mutate(undefined, { onSuccess: onDeleted })}>
          {pending ? "Deleting..." : "Delete blog"}
        </button>
      </Modal.Footer>
    </Modal>
  );
}
