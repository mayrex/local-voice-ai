---
name: add-agent-tool
description: Add a new @function_tool() method to the Jarvis Assistant in local_voice_ai/agent.py
---

# Add Agent Tool

Add a new tool to the `Assistant` class in `local_voice_ai/agent.py`.

## Requirements for every tool method

- Decorated with `@function_tool()`.
- Implemented as an asynchronous method inside the `Assistant` class.
- First parameter: `self`.
- Second parameter: `context: RunContext`.
- All additional parameters must have appropriate Python type annotations.
- Include a descriptive docstring explaining the tool's purpose.
- The docstring must contain an `Args:` section documenting every parameter.
- Return a plain string or a dictionary. Never return manually serialized JSON strings.
- Follow the existing project's naming conventions, imports, error-handling patterns and coding style.
- Use only dependencies already available in the project unless a new dependency is strictly necessary.

## Implementation workflow

When this skill is invoked:

1. Read `local_voice_ai/agent.py` and inspect the existing `Assistant` implementation.
2. Identify the requested tool name from `$ARGUMENTS`.
3. Determine the expected functionality of the tool.
4. If the requested functionality is unclear or missing, ask the user what the tool should do before implementing it. Do not invent its behavior.
5. Design the method signature, including appropriately typed parameters.
6. Implement the tool inside the existing `Assistant` class.
7. Add any necessary imports, avoiding duplicates.
8. Check for naming conflicts with existing tools and methods.
9. Verify that the implementation follows all requirements listed above.
10. Review the final changes and report what was implemented.

## Important constraints

- Do not rewrite the entire `agent.py` file.
- Do not remove or modify existing tools unless explicitly requested.
- Do not create duplicate methods or imports.
- Do not introduce unnecessary dependencies.
- Do not implement placeholder functionality that pretends to work.
- Preserve the existing architecture and behavior of Jarvis.

## Usage

Invoke the skill using:

`/add-agent-tool search_the_web`

or:

`/add-agent-tool open_url`

The argument specifies the name of the tool to create. The user must also specify its expected behavior whenever that information cannot be established from the request.
