import { Extension } from "@tiptap/react";
import { Plugin, PluginKey } from "@tiptap/pm/state";

/**
 * Checklist tick (D84): marks a checkbox ticked by hand so CSS draws its check
 * once (`.check-animate`); boxes already ticked when a note opens stay still.
 */
export const ChecklistMotion = Extension.create({
  name: "checklistMotion",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("checklistMotion"),
        props: {
          handleDOMEvents: {
            change: (_view, event) => {
              const box = event.target;
              if (
                box instanceof HTMLInputElement &&
                box.type === "checkbox" &&
                box.checked
              ) {
                box.classList.add("check-animate");
                // The pop is the longer of the two animations.
                const done = (end: AnimationEvent) => {
                  if (end.animationName !== "motion-icon-pop") return;
                  box.classList.remove("check-animate");
                  box.removeEventListener("animationend", done);
                };
                box.addEventListener("animationend", done);
              }
              return false;
            },
          },
        },
      }),
    ];
  },
});
