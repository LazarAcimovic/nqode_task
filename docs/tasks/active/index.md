# Active implementation tasks

> Open and finished tasks live as individual files in this folder. Read this index first, then only the
> task file you are working on. **Resume at the first unchecked subtask** and tick it in the
> same commit as its work. Finished tasks stay here, whole and ticked (per D-033).

Progress counts subtasks; a subtask counts as done only when every one of its boxes is ticked.

`What's left` describes the *remaining* work in a dozen words or so; it never restates the
count, and it only changes when the shape of what remains changes.

| Task | Title | Progress | What's left | Depends on | Blocks | File |
|---|---|---|---|---|---|---|
| Task 1 | Setup and input | 0/2 | Project setup, then loading the input files | Nothing | Tasks 2, 3, 4, 5 | [task-01-setup-and-input.md](task-01-setup-and-input.md) |
| Task 2 | Policy | 0/3 | Category and amount, decision steps, reasoning | Task 1 | Tasks 4, 5 | [task-02-policy.md](task-02-policy.md) |
| Task 3 | Reading documents with the AI model | 0/3 | Model request, pacing and retries, saved answers | Tasks 1, 2 | Tasks 4, 5 | [task-03-reading-documents.md](task-03-reading-documents.md) |
| Task 4 | Command-line program | 0/2 | The run command and the regression check | Tasks 2, 3 | Task 5 | [task-04-command-line-program.md](task-04-command-line-program.md) |
| Task 5 | Real run and README | 0/3 | Expected results, a real run, the README | Task 4 | Nothing | [task-05-real-run-and-readme.md](task-05-real-run-and-readme.md) |
