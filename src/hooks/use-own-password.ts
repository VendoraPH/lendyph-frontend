import { useState } from "react";
import { passwordAnswer } from "@/lib/own-password";

export interface OwnPassword {
  /** Props for `OwnPasswordField`. */
  field: { value: string; refusal: string | null; onChange: (value: string) => void };
  /** True once something is typed. */
  entered: boolean;
  /**
   * Hand the typed password to `send`, emptying the field at once. Resolves
   * true when the action went through, false when the server refused the
   * password (its words then show beside the field); throws any other failure.
   */
  attempt: (send: (password: string) => Promise<unknown>) => Promise<boolean>;
  /** Forget the password and the last refusal, as the window closes. */
  clear: () => void;
}

/** The password typed into one window: held only until it is sent or the window closes. */
export function useOwnPassword(): OwnPassword {
  const [value, setValue] = useState("");
  const [refusal, setRefusal] = useState<string | null>(null);

  const clear = () => {
    setValue("");
    setRefusal(null);
  };

  return {
    field: {
      value,
      refusal,
      onChange: (next) => {
        setValue(next);
        setRefusal(null);
      },
    },
    entered: value !== "",
    attempt: async (send) => {
      clear();
      const refused = await passwordAnswer(send(value));
      if (refused === null) return true;
      setValue("");
      setRefusal(refused);
      return false;
    },
    clear,
  };
}
