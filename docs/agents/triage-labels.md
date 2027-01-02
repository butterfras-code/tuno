# Triage labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the tUno tasks in the maintainer’s deck.

| Role in mattpocock/skills | In the deck | Meaning |
| --- | --- | --- |
| `needs-triage` | `needs-triage` label | Maintainer needs to evaluate this item |
| `needs-info` | `needs-info` label | Waiting on the reporter for more information |
| `ready-for-agent` | `ready-for-agent` label | Fully specified, ready for an agent to pick up once assigned |
| `ready-for-human` | `ready-for-human` label | Requires a person to implement or carry out |
| `wontfix` | `Cancelled` label, in the Done column | Will not be actioned; requires the maintainer's approval |

- An item carries at most one of these triage labels. Remove the old one when its role changes.
- `ready-for-agent` does not assign the work, or authorize merging or publishing.
- Triage labels do not replace categories, priorities or existing labels. `Parked`, `Owner decision` and `Classroom test` keep their meanings. Do not promote a `Parked` item without the maintainer's approval.
- Review panel chats are in the Faculty Lounge, not among the tasks. They are not backlog work.
