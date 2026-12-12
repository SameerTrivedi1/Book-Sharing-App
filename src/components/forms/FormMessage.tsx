/** A coloured box at the top of a form: red for problems, green for success. */
export default function FormMessage({ kind, children }: { kind: "error" | "success"; children: string }) {
  return (
    <p
      role={kind === "error" ? "alert" : "status"}
      className={
        "rounded-lg px-4 py-3 text-sm " +
        (kind === "error"
          ? "bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-200"
          : "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200")
      }
    >
      {children}
    </p>
  );
}
