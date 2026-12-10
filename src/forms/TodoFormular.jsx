import "./Formular.css";
import { useState } from "react";
import Seitenkopf from "../components/Seitenkopf/Seitenkopf";
import FormularEingabe from "../components/FormularEingabe/FormularEingabe";
import KategorienAuswahl from "../components/KategorienAuswahl/KategorienAuswahl";
import FormularMessagebox from "../components/FormularMessagebox/FormularMessageBox";

function TodoFormular({ todo = null, onSubmit, onClose, categories }) {
  const [error, setError] = useState("");
  const isEditing = Boolean(todo);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const formData = new FormData(event.currentTarget);

    try {
      const values = {
        title: formData.get("title").trim(),
        categoryId: Number(formData.get("categoryId")) || null,
      };

      await onSubmit(
        isEditing
          ? { id: todo.id, ...values }
          : values
      );

      onClose();
    } catch (submitError) {
      setError(
        submitError.message ||
          `To-do konnte nicht ${isEditing ? "bearbeitet" : "erstellt"} werden.`
      );
    }
  }

  return (
    <div className="modal-backdrop">
      <section
        className="todo-form"
        role="dialog"
        aria-modal="true"
        aria-labelledby="todo-form-title"
      >
        <Seitenkopf
          eyebrowText="Was gibt es zu tun?"
          header={isEditing ? "To-do bearbeiten" : "Neues To-do"}
        />

        <form onSubmit={handleSubmit}>
          <FormularEingabe
            label="Name des Eintrags"
            name="title"
            placeholder="Namen eingeben"
            defaultValue={todo?.title ?? ""}
          />

          <KategorienAuswahl
            categories={categories}
            selectedCategoryId={todo?.categoryId ?? null}
          />

          <FormularMessagebox type="error" message={error} />

          <div className="todo-form__actions">
            <button type="button" onClick={onClose}>Zurück</button>
            <button type="submit">
              {isEditing ? "Übernehmen" : "Erstellen"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default TodoFormular;