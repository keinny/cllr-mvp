"""Fictional demonstration data for "Mwamba Municipal Council".

Every name, figure and record here is invented for the demo. None of it is an
actual council record. The same data is exported to the frontend's mock mode
by scripts/build_sample_data.py, so the two never drift apart.
"""

from __future__ import annotations

from typing import Any

COUNCIL_NAME = "Mwamba Municipal Council"
CHAMBER = "Council Chamber, Civic Centre"
COMMITTEE_ROOM = "Committee Room 2, Civic Centre"

DEMO_USERS: list[dict[str, Any]] = [
    {"id": "cllr-mulenga", "name": "Cllr. Grace Mulenga", "role": "councillor", "title": "Councillor, Ward 4 (Kabanana)",
     "councillorId": "c04"},
    {"id": "sec-mwale", "name": "Mrs. Chileshe Mwale", "role": "secretary", "title": "Council Secretary", "councillorId": None},
    {"id": "mgmt-siame", "name": "Mr. Daniel Siame", "role": "management", "title": "Director of Finance", "councillorId": None},
    {"id": "admin-kalaba", "name": "Mr. Brian Kalaba", "role": "admin", "title": "ICT Officer (System Administrator)", "councillorId": None},
]

# Standing committees.
FGP = "Finance and General Purposes Committee"
PWD = "Plans, Works and Development Committee"
SOC = "Public Health and Social Services Committee"


def _seat(committee: str, role: str) -> dict[str, str]:
    return {"name": committee, "role": role}


COUNCILLORS: list[dict[str, Any]] = [
    {"id": "c01", "name": "Cllr. Mwila Chanda (Mayor)", "ward": "Ward 1 (Central)",
     "committees": []},
    {"id": "c02", "name": "Cllr. Joseph Banda (Deputy Mayor)", "ward": "Ward 2 (Chimwemwe)",
     "committees": [_seat(FGP, "Chairperson")]},
    {"id": "c03", "name": "Cllr. Ruth Phiri", "ward": "Ward 3 (Kawama)",
     "committees": [_seat(PWD, "Member"), _seat(SOC, "Member")]},
    {"id": "c04", "name": "Cllr. Grace Mulenga", "ward": "Ward 4 (Kabanana)",
     "committees": [_seat(SOC, "Chairperson"), _seat(FGP, "Member")]},
    {"id": "c05", "name": "Cllr. Emmanuel Tembo", "ward": "Ward 5 (Mutende)",
     "committees": [_seat(PWD, "Chairperson")]},
    {"id": "c06", "name": "Cllr. Natasha Zulu", "ward": "Ward 6 (Lubuto)",
     "committees": [_seat(FGP, "Vice Chairperson"), _seat(SOC, "Member")]},
    {"id": "c07", "name": "Cllr. Patrick Musonda", "ward": "Ward 7 (Mukuba)",
     "committees": [_seat(PWD, "Vice Chairperson")]},
    {"id": "c08", "name": "Cllr. Agnes Lungu", "ward": "Ward 8 (Nkana)",
     "committees": [_seat(SOC, "Vice Chairperson")]},
    {"id": "c09", "name": "Cllr. Collins Mwansa", "ward": "Ward 9 (Chiwala)",
     "committees": [_seat(PWD, "Member"), _seat(FGP, "Member")]},
    {"id": "c10", "name": "Cllr. Beatrice Kabwe", "ward": "Ward 10 (Kamitondo)",
     "committees": [_seat(FGP, "Member")]},
    {"id": "c11", "name": "Cllr. Kelvin Sakala", "ward": "Ward 11 (Twatasha)",
     "committees": [_seat(PWD, "Member")]},
    {"id": "c12", "name": "Cllr. Memory Nkonde", "ward": "Ward 12 (Riverside)",
     "committees": [_seat(SOC, "Member")]},
]


def _meeting(id_, ref, title, type_, date, time, venue, status, description, chair="Cllr. Mwila Chanda (Mayor)"):
    return {
        "id": id_,
        "reference": ref,
        "title": title,
        "type": type_,
        "date": date,
        "startTime": time,
        "venue": venue,
        "status": status,
        "description": description,
        "notice": (
            f"NOTICE is hereby given that the {title} of {COUNCIL_NAME} will be held in the "
            f"{venue} at {time} hours. Members are requested to attend. (Sample notice: fictional data.)"
        ),
        "chair": chair,
        "createdAt": f"{date}T08:00:00+02:00",
        "updatedAt": f"{date}T08:00:00+02:00",
    }


MEETINGS: list[dict[str, Any]] = [
    _meeting("m-2026-12-fc", "MMC/FC/04/2026", "Fourth Quarter Full Council Meeting", "Full Council Meeting",
             "2026-12-17", "09:00", CHAMBER, "Published",
             "Quarterly Full Council Meeting to consider committee reports, the 2027 draft budget estimates and departmental reports."),
    _meeting("m-2026-12-pwd", "MMC/PWD/06/2026", "Plans, Works and Development Committee", "Committee Meeting",
             "2026-12-15", "10:00", COMMITTEE_ROOM, "Published",
             "Committee meeting to consider planning applications, road works progress and the drainage programme.",
             chair="Cllr. Emmanuel Tembo"),
    _meeting("m-2026-12-mgmt", "MMC/MGT/23/2026", "Management Meeting", "Management Meeting",
             "2026-12-21", "14:00", "Town Clerk's Boardroom", "Draft",
             "Internal management meeting to review implementation of council resolutions (draft, not yet circulated).",
             chair="Mr. Kennedy Mumba (Town Clerk)"),
    _meeting("m-2026-12-fgp", "MMC/FGP/06/2026", "Finance and General Purposes Committee", "Committee Meeting",
             "2026-12-03", "09:30", COMMITTEE_ROOM, "Completed",
             "Committee meeting to consider the 2027 draft budget estimates and the third quarter financial performance report.",
             chair="Cllr. Joseph Banda (Deputy Mayor)"),
    _meeting("m-2026-10-fc", "MMC/FC/03/2026", "Third Quarter Ordinary Council Meeting", "Ordinary Council Meeting",
             "2026-10-29", "09:00", CHAMBER, "Completed",
             "Ordinary meeting of Council to consider committee reports and departmental reports for the third quarter."),
    _meeting("m-2026-08-sp", "MMC/SP/01/2026", "Special Council Meeting on the 2026 Supplementary Budget", "Special Council Meeting",
             "2026-08-14", "10:00", CHAMBER, "Completed",
             "Special meeting convened to consider the 2026 supplementary budget for emergency drainage works."),
    _meeting("m-2026-07-fc", "MMC/FC/02/2026", "Second Quarter Ordinary Council Meeting", "Ordinary Council Meeting",
             "2026-07-30", "09:00", CHAMBER, "Archived",
             "Ordinary meeting of Council for the second quarter."),
    _meeting("m-2026-04-fc", "MMC/FC/01/2026", "First Quarter Full Council Meeting", "Full Council Meeting",
             "2026-04-29", "09:00", CHAMBER, "Archived",
             "Full Council Meeting for the first quarter."),
    _meeting("m-2025-12-fc", "MMC/FC/04/2025", "Budget Full Council Meeting 2026", "Full Council Meeting",
             "2025-12-18", "09:00", CHAMBER, "Archived",
             "Full Council Meeting at which the 2026 annual budget was considered and approved."),
    _meeting("m-2025-10-fc", "MMC/FC/03/2025", "Third Quarter Ordinary Council Meeting 2025", "Ordinary Council Meeting",
             "2025-10-30", "09:00", CHAMBER, "Archived",
             "Ordinary meeting of Council for the third quarter of 2025."),
]


def _item(meeting_id, n, title, description, department, presenter="", status="Published", related=None):
    return {
        "id": f"{meeting_id}-a{n:02d}",
        "meetingId": meeting_id,
        "number": n,
        "title": title,
        "description": description,
        "department": department,
        "presenter": presenter,
        "status": status,
        "relatedResolutionIds": related or [],
    }


FC = "m-2026-12-fc"
AGENDA: list[dict[str, Any]] = [
    _item(FC, 1, "Opening and prayers", "Call to order by His Worship the Mayor and opening prayer.", "Office of the Town Clerk", "His Worship the Mayor"),
    _item(FC, 2, "Confirmation of previous minutes", "Minutes of the Ordinary Council Meeting held on 29 October 2026, for confirmation.", "Office of the Town Clerk", "Council Secretary", related=["r-2026-10-01", "r-2026-10-02"]),
    _item(FC, 3, "Matters arising", "Progress on resolutions of the previous meeting.", "Office of the Town Clerk", "Town Clerk", related=["r-2026-10-01"]),
    _item(FC, 4, "Reports from committees", "Report of the Finance and General Purposes Committee held on 03 December 2026.", "Finance", "Chairperson, Finance and General Purposes Committee", related=["r-2026-12-fgp-01"]),
    _item(FC, 5, "Finance and budget matters: 2027 draft budget estimates", "Presentation of the 2027 draft revenue and expenditure estimates for consideration.", "Finance", "Director of Finance"),
    _item(FC, 6, "Departmental reports", "Quarterly reports from Engineering Services and Public Health.", "Engineering Services", "Director of Engineering Services"),
    _item(FC, 7, "Planning and development matters", "Planning applications recommended by the Plans, Works and Development Committee.", "Planning and Development", "Director of Planning"),
    _item(FC, 8, "Motions and notices of motion", "Notice of motion on extending market trading hours (Cllr. Natasha Zulu).", "Legal Services", "Cllr. Natasha Zulu"),
    _item(FC, 9, "Any other business", "Matters admitted by the Chair.", "Office of the Town Clerk", "His Worship the Mayor"),
    _item(FC, 10, "Closing", "Closing remarks and prayer.", "Office of the Town Clerk", "His Worship the Mayor"),
    # Plans, Works and Development Committee (upcoming)
    _item("m-2026-12-pwd", 1, "Planning applications", "Applications for change of land use and building plans.", "Planning and Development", "Director of Planning"),
    _item("m-2026-12-pwd", 2, "Township roads programme progress", "Progress on the 2026 township roads rehabilitation programme.", "Engineering Services", "Director of Engineering Services", related=["r-2026-04-01"]),
    _item("m-2026-12-pwd", 3, "Drainage works update", "Update on emergency drainage works funded by the supplementary budget.", "Engineering Services", "Director of Engineering Services", related=["r-2026-08-01"]),
    # Management meeting (draft)
    _item("m-2026-12-mgmt", 1, "Review of outstanding council resolutions", "Department-by-department review of overdue resolutions.", "Office of the Town Clerk", "Town Clerk", status="Draft"),
    _item("m-2026-12-mgmt", 2, "Year-end staff leave schedule", "Approval of the year-end leave roster.", "Human Resources and Administration", "Director of Human Resources", status="Draft"),
    # Finance and General Purposes Committee (completed)
    _item("m-2026-12-fgp", 1, "2027 draft budget estimates", "Consideration of the 2027 draft budget estimates.", "Finance", "Director of Finance", status="Discussed", related=["r-2026-12-fgp-01"]),
    _item("m-2026-12-fgp", 2, "Third quarter financial performance report", "Revenue collection and expenditure against budget, July to September 2026.", "Finance", "Director of Finance", status="Discussed"),
    # Ordinary Council, October 2026
    _item("m-2026-10-fc", 1, "Confirmation of previous minutes", "Minutes of the Ordinary Council Meeting held on 30 July 2026.", "Office of the Town Clerk", "Council Secretary", status="Discussed"),
    _item("m-2026-10-fc", 2, "Market rehabilitation", "Report on the rehabilitation of Chisokone Market stalls.", "Housing and Social Services", "Director of Housing and Social Services", status="Discussed", related=["r-2026-10-01"]),
    _item("m-2026-10-fc", 3, "Solid waste management", "Report on refuse collection coverage and the proposed new collection schedule.", "Public Health", "Director of Public Health", status="Discussed", related=["r-2026-10-02"]),
    _item("m-2026-10-fc", 4, "Staff establishment", "Filling of vacant positions in the Engineering Services department.", "Human Resources and Administration", "Director of Human Resources", status="Deferred", related=["r-2026-10-03"]),
    # Special Council, August 2026
    _item("m-2026-08-sp", 1, "2026 supplementary budget for emergency drainage works", "Consideration of a supplementary budget following flooding in Wards 3 and 9.", "Finance", "Director of Finance", status="Discussed", related=["r-2026-08-01"]),
    # Ordinary Council, July 2026
    _item("m-2026-07-fc", 1, "Street lighting", "Report on the installation of solar street lights on the main township roads.", "Engineering Services", "Director of Engineering Services", status="Discussed", related=["r-2026-07-01"]),
    _item("m-2026-07-fc", 2, "Revenue enhancement", "Measures to improve the collection of property rates.", "Finance", "Director of Finance", status="Discussed", related=["r-2026-07-02"]),
    # Full Council, April 2026
    _item("m-2026-04-fc", 1, "Township roads rehabilitation programme", "Approval of the 2026 township roads programme.", "Engineering Services", "Director of Engineering Services", status="Discussed", related=["r-2026-04-01"]),
    _item("m-2026-04-fc", 2, "Public health by-laws review", "Review of the public health by-laws on food premises.", "Legal Services", "Director of Legal Services", status="Discussed", related=["r-2026-04-02"]),
    # Budget Full Council, December 2025
    _item("m-2025-12-fc", 1, "2026 annual budget", "Consideration and approval of the 2026 annual budget.", "Finance", "Director of Finance", status="Discussed", related=["r-2025-12-01"]),
    # Ordinary Council, October 2025
    _item("m-2025-10-fc", 1, "Bus station upgrade", "Report on the upgrade of the main bus station.", "Engineering Services", "Director of Engineering Services", status="Discussed", related=["r-2025-10-01"]),
]


def _note(date, note, author="Office of the Town Clerk"):
    return {"date": date, "note": note, "author": author}


def _res(id_, ref, meeting_id, agenda_item_id, subject, wording, department, adopted, target, status, record="Recorded", notes=None,
         proposed=None, seconded=None):
    return {
        "id": id_,
        "reference": ref,
        "meetingId": meeting_id,
        "agendaItemId": agenda_item_id,
        "subject": subject,
        "wording": wording,
        "department": department,
        "dateAdopted": adopted,
        "targetDate": target,
        "status": status,
        "recordStatus": record,
        "proposedBy": proposed,
        "secondedBy": seconded,
        "progressNotes": notes or [],
    }


RESOLUTIONS: list[dict[str, Any]] = [
    _res("r-2026-12-fgp-01", "FGP/06/2026/01", "m-2026-12-fgp", "m-2026-12-fgp-a01",
         "Recommendation on the 2027 draft budget estimates",
         "That the Committee RECOMMENDS to Council the adoption of the 2027 draft budget estimates, subject to the revisions to the revenue estimates presented by the Director of Finance.",
         "Finance", None, "2026-12-17", "Pending", record="Draft", proposed="c06", seconded="c04",
         notes=[_note("2026-12-04", "Committee recommendation to be presented to Full Council on 17 December 2026.", "Finance")]),
    _res("r-2026-10-01", "FC/03/2026/01", "m-2026-10-fc", "m-2026-10-fc-a02",
         "Rehabilitation of Chisokone Market stalls",
         "That Council APPROVES the rehabilitation of 120 market stalls at Chisokone Market, to be financed from the Market Development Fund, and DIRECTS the Director of Housing and Social Services to report progress at the next meeting.",
         "Housing and Social Services", "2026-10-29", "2027-03-31", "In progress", proposed="c04", seconded="c08",
         notes=[_note("2026-11-20", "Bills of quantities completed; procurement notice published.", "Housing and Social Services")]),
    _res("r-2026-10-02", "FC/03/2026/02", "m-2026-10-fc", "m-2026-10-fc-a03",
         "New refuse collection schedule",
         "That Council ADOPTS the revised refuse collection schedule with twice-weekly collection in high-density wards with effect from 01 December 2026.",
         "Public Health", "2026-10-29", "2026-12-01", "Completed", proposed="c08", seconded="c04",
         notes=[_note("2026-12-01", "New schedule in effect; ward notices distributed.", "Public Health")]),
    _res("r-2026-10-03", "FC/03/2026/03", "m-2026-10-fc", "m-2026-10-fc-a04",
         "Filling of vacant engineering positions",
         "That consideration of the filling of vacant positions in Engineering Services be DEFERRED to the next meeting pending Treasury authority.",
         "Human Resources and Administration", "2026-10-29", None, "Deferred", proposed="c05", seconded="c07"),
    _res("r-2026-08-01", "SP/01/2026/01", "m-2026-08-sp", "m-2026-08-sp-a01",
         "2026 supplementary budget for emergency drainage works",
         "That Council APPROVES a supplementary budget for emergency drainage works in Wards 3 and 9, and DIRECTS the Director of Engineering Services to complete the works before the onset of the 2026/2027 rains.",
         "Engineering Services", "2026-08-14", "2026-11-30", "In progress", proposed="c03", seconded="c09",
         notes=[_note("2026-09-15", "Contractor mobilised in Ward 3.", "Engineering Services"),
                _note("2026-11-25", "Ward 3 works 90% complete; Ward 9 works 55% complete.", "Engineering Services")]),
    _res("r-2026-07-01", "FC/02/2026/01", "m-2026-07-fc", "m-2026-07-fc-a01",
         "Solar street lights on main township roads",
         "That Council APPROVES the installation of solar street lights along Independence Avenue and Freedom Way.",
         "Engineering Services", "2026-07-30", "2026-10-31", "Completed", proposed="c07", seconded="c04",
         notes=[_note("2026-10-28", "Installation completed and handed over.", "Engineering Services")]),
    _res("r-2026-07-02", "FC/02/2026/02", "m-2026-07-fc", "m-2026-07-fc-a02",
         "Property rates collection drive",
         "That Council DIRECTS the Director of Finance to carry out a property rates collection drive and report quarterly on collections.",
         "Finance", "2026-07-30", "2026-09-30", "Not implemented", proposed="c10", seconded="c02",
         notes=[_note("2026-10-05", "Drive postponed owing to delays in updating the valuation roll.", "Finance")]),
    _res("r-2026-04-01", "FC/01/2026/01", "m-2026-04-fc", "m-2026-04-fc-a01",
         "2026 township roads rehabilitation programme",
         "That Council APPROVES the 2026 township roads rehabilitation programme covering 14.5 km of township roads.",
         "Engineering Services", "2026-04-29", "2026-11-30", "In progress", proposed="c05", seconded="c03",
         notes=[_note("2026-09-30", "8.2 km completed.", "Engineering Services")]),
    _res("r-2026-04-02", "FC/01/2026/02", "m-2026-04-fc", "m-2026-04-fc-a02",
         "Review of public health by-laws on food premises",
         "That Council DIRECTS the Director of Legal Services to prepare revised draft by-laws on food premises for consideration by Council.",
         "Legal Services", "2026-04-29", "2026-09-30", "Pending", proposed="c04", seconded="c06"),
    _res("r-2025-12-01", "FC/04/2025/01", "m-2025-12-fc", "m-2025-12-fc-a01",
         "Approval of the 2026 annual budget",
         "That Council APPROVES the 2026 annual budget as presented by the Director of Finance.",
         "Finance", "2025-12-18", "2026-01-01", "Completed", proposed="c02", seconded="c10"),
    _res("r-2025-10-01", "FC/03/2025/01", "m-2025-10-fc", "m-2025-10-fc-a01",
         "Upgrade of the main bus station",
         "That Council APPROVES the phased upgrade of the main bus station, beginning with the passenger shelter and ablution block.",
         "Engineering Services", "2025-10-30", "2026-06-30", "Completed", proposed="c04", seconded="c05",
         notes=[_note("2026-06-20", "Phase 1 completed.", "Engineering Services")]),
]


def _doc(id_, meeting_id, agenda_item_id, title, category, file_name, *, status="Published", version=1,
         group=None, department=None, description="", uploaded="2026-12-08T10:00:00+02:00",
         by="Mrs. Chileshe Mwale", budget_year=None, budget_type=None, figure=None):
    kind = file_name.rsplit(".", 1)[-1].lower()
    return {
        "id": id_,
        "versionGroupId": group or id_,
        "version": version,
        "meetingId": meeting_id,
        "agendaItemId": agenda_item_id,
        "title": title,
        "category": category,
        "status": status,
        "fileKind": {"png": "image", "jpg": "image", "jpeg": "image"}.get(kind, kind),
        "fileName": file_name,
        "sizeBytes": 0,  # filled in from the real sample file when the store loads
        "department": department,
        "description": description,
        "uploadedAt": uploaded,
        "uploadedBy": by,
        "budgetYear": budget_year,
        "budgetType": budget_type,
        "demoFigureZmw": figure,
    }


DOCUMENTS: list[dict[str, Any]] = [
    # --- December 2026 Full Council pack
    _doc("d-fc-notice", FC, None, "Notice of the Fourth Quarter Full Council Meeting", "Meeting notice", "fc-dec-2026-notice.pdf",
         department="Office of the Town Clerk", description="Formal notice convening the meeting.", uploaded="2026-12-03T09:00:00+02:00"),
    _doc("d-fc-agenda", FC, None, "Agenda: Fourth Quarter Full Council Meeting", "Agenda", "fc-dec-2026-agenda.pdf",
         department="Office of the Town Clerk", description="Order of business for the meeting.", uploaded="2026-12-03T09:05:00+02:00"),
    _doc("d-fc-prev-minutes", FC, f"{FC}-a02", "Minutes of the Ordinary Council Meeting, 29 October 2026 (for confirmation)", "Previous minutes",
         "minutes-oct-2026.pdf", department="Office of the Town Clerk", description="Unconfirmed minutes presented for confirmation.",
         uploaded="2026-12-03T09:10:00+02:00"),
    _doc("d-fc-matters", FC, f"{FC}-a03", "Matters arising: progress on October resolutions", "Supporting document", "matters-arising-dec-2026.pdf",
         department="Office of the Town Clerk", uploaded="2026-12-05T11:00:00+02:00"),
    _doc("d-fc-fgp-report-v1", FC, f"{FC}-a04", "Report of the Finance and General Purposes Committee", "Committee report", "fgp-report-dec-2026-v1.pdf",
         status="Superseded", group="g-fc-fgp-report", department="Finance", uploaded="2026-12-05T15:00:00+02:00",
         description="First issue. Superseded by version 2."),
    _doc("d-fc-fgp-report-v2", FC, f"{FC}-a04", "Report of the Finance and General Purposes Committee", "Committee report", "fgp-report-dec-2026-v2.pdf",
         version=2, group="g-fc-fgp-report", department="Finance", uploaded="2026-12-09T08:30:00+02:00",
         description="Revised: corrected the revenue table on page 2."),
    _doc("d-fc-budget-2027", FC, f"{FC}-a05", "2027 Draft Budget Estimates", "Budget", "draft-budget-2027.pdf",
         department="Finance", description="Draft revenue and expenditure estimates for 2027.", uploaded="2026-12-08T09:00:00+02:00",
         budget_year=2027, budget_type="Revenue estimates", figure=162_400_000),
    _doc("d-fc-budget-2027-xlsx", FC, f"{FC}-a05", "2027 Draft Budget Workings (spreadsheet)", "Financial report", "draft-budget-2027-workings.xlsx",
         department="Finance", description="Spreadsheet workings supporting the draft estimates.", uploaded="2026-12-08T09:05:00+02:00",
         budget_year=2027, budget_type="Departmental allocation"),
    _doc("d-fc-eng-report", FC, f"{FC}-a06", "Engineering Services Quarterly Report", "Departmental report", "engineering-q4-2026.pdf",
         department="Engineering Services", uploaded="2026-12-07T14:00:00+02:00"),
    _doc("d-fc-health-report", FC, f"{FC}-a06", "Public Health Quarterly Report", "Departmental report", "public-health-q4-2026.pdf",
         department="Public Health", uploaded="2026-12-09T16:00:00+02:00"),
    _doc("d-fc-planning", FC, f"{FC}-a07", "Planning Applications Schedule (Word source)", "Supporting document", "planning-applications-dec-2026.docx",
         department="Planning and Development", description="Editable Word source of the planning applications schedule.",
         uploaded="2026-12-08T12:00:00+02:00"),
    _doc("d-fc-motion", FC, f"{FC}-a08", "Notice of Motion: Market Trading Hours", "Supporting document", "motion-market-hours.pdf",
         department="Legal Services", uploaded="2026-12-06T10:00:00+02:00"),
    _doc("d-fc-draft-aob", FC, f"{FC}-a09", "Draft briefing note for any other business", "Supporting document", "aob-briefing-draft.pdf",
         status="Draft", department="Office of the Town Clerk", description="Draft: not yet published to members.",
         uploaded="2026-12-09T17:00:00+02:00"),
    # --- Plans, Works and Development Committee
    _doc("d-pwd-agenda", "m-2026-12-pwd", None, "Agenda: Plans, Works and Development Committee", "Agenda", "pwd-dec-2026-agenda.pdf",
         department="Planning and Development", uploaded="2026-12-08T09:00:00+02:00"),
    _doc("d-pwd-roads", "m-2026-12-pwd", "m-2026-12-pwd-a02", "Township Roads Programme Progress Report", "Project report", "roads-progress-dec-2026.pdf",
         department="Engineering Services", uploaded="2026-12-09T10:00:00+02:00"),
    # --- Management meeting (draft)
    _doc("d-mgmt-agenda", "m-2026-12-mgmt", None, "Draft agenda: Management Meeting", "Agenda", "mgmt-dec-2026-agenda.pdf",
         status="Draft", department="Office of the Town Clerk", uploaded="2026-12-09T15:00:00+02:00"),
    # --- Finance and General Purposes Committee
    _doc("d-fgp-minutes", "m-2026-12-fgp", None, "Draft minutes: Finance and General Purposes Committee, 03 December 2026", "Draft minutes",
         "fgp-minutes-dec-2026.pdf", status="Awaiting review", department="Finance", uploaded="2026-12-05T12:00:00+02:00"),
    _doc("d-fgp-q3-perf", "m-2026-12-fgp", "m-2026-12-fgp-a02", "Third Quarter 2026 Financial Performance Report", "Financial report",
         "financial-performance-q3-2026.pdf", department="Finance", uploaded="2026-11-28T09:00:00+02:00",
         budget_year=2026, budget_type="Financial performance report", figure=31_750_000),
    _doc("d-fgp-q3-exp", "m-2026-12-fgp", "m-2026-12-fgp-a02", "Expenditure Report, July to September 2026", "Financial report",
         "expenditure-q3-2026.pdf", department="Finance", uploaded="2026-11-28T09:10:00+02:00",
         budget_year=2026, budget_type="Expenditure report", figure=28_900_000),
    # --- October 2026 Ordinary Council
    _doc("d-oct-agenda", "m-2026-10-fc", None, "Agenda: Third Quarter Ordinary Council Meeting", "Agenda", "fc-oct-2026-agenda.pdf",
         department="Office of the Town Clerk", uploaded="2026-10-22T09:00:00+02:00"),
    _doc("d-oct-minutes", "m-2026-10-fc", None, "Draft minutes: Ordinary Council Meeting, 29 October 2026", "Draft minutes", "minutes-oct-2026.pdf",
         department="Office of the Town Clerk", description="Awaiting confirmation at the December Full Council Meeting.",
         uploaded="2026-11-05T09:00:00+02:00"),
    _doc("d-oct-market", "m-2026-10-fc", "m-2026-10-fc-a02", "Chisokone Market Rehabilitation Report", "Departmental report", "market-rehab-report.pdf",
         department="Housing and Social Services", uploaded="2026-10-22T09:30:00+02:00"),
    # --- August 2026 Special Council
    _doc("d-aug-supp-budget", "m-2026-08-sp", "m-2026-08-sp-a01", "2026 Supplementary Budget: Emergency Drainage Works", "Budget", "supplementary-budget-2026.pdf",
         department="Finance", uploaded="2026-08-07T09:00:00+02:00", budget_year=2026, budget_type="Supplementary budget", figure=6_800_000),
    _doc("d-aug-minutes", "m-2026-08-sp", None, "Confirmed minutes: Special Council Meeting, 14 August 2026", "Confirmed minutes", "minutes-aug-2026-special.pdf",
         department="Office of the Town Clerk", uploaded="2026-11-02T09:00:00+02:00"),
    # --- July / April 2026
    _doc("d-jul-minutes", "m-2026-07-fc", None, "Confirmed minutes: Ordinary Council Meeting, 30 July 2026", "Confirmed minutes", "minutes-jul-2026.pdf",
         status="Archived", department="Office of the Town Clerk", uploaded="2026-11-02T09:05:00+02:00"),
    _doc("d-apr-minutes", "m-2026-04-fc", None, "Confirmed minutes: Full Council Meeting, 29 April 2026", "Confirmed minutes", "minutes-apr-2026.pdf",
         status="Archived", department="Office of the Town Clerk", uploaded="2026-08-05T09:00:00+02:00"),
    _doc("d-apr-capital", "m-2026-04-fc", "m-2026-04-fc-a01", "2026 Capital Projects Programme", "Project report", "capital-projects-2026.pdf",
         status="Archived", department="Engineering Services", uploaded="2026-04-20T09:00:00+02:00",
         budget_year=2026, budget_type="Capital projects", figure=24_300_000),
    # --- December 2025 Budget Council
    _doc("d-2025-budget", "m-2025-12-fc", "m-2025-12-fc-a01", "Approved Annual Budget 2026", "Budget", "approved-budget-2026.pdf",
         status="Archived", department="Finance", uploaded="2025-12-10T09:00:00+02:00",
         budget_year=2026, budget_type="Approved annual budget", figure=148_500_000),
    _doc("d-2025-alloc", "m-2025-12-fc", "m-2025-12-fc-a01", "Departmental Allocations 2026", "Budget", "departmental-allocations-2026.pdf",
         status="Archived", department="Finance", uploaded="2025-12-10T09:05:00+02:00",
         budget_year=2026, budget_type="Departmental allocation"),
    _doc("d-2025-minutes", "m-2025-12-fc", None, "Confirmed minutes: Budget Full Council Meeting, 18 December 2025", "Confirmed minutes", "minutes-dec-2025.pdf",
         status="Archived", department="Office of the Town Clerk", uploaded="2026-05-02T09:00:00+02:00"),
    _doc("d-2025-oct-minutes", "m-2025-10-fc", None, "Confirmed minutes: Ordinary Council Meeting, 30 October 2025", "Confirmed minutes", "minutes-oct-2025.pdf",
         status="Archived", department="Office of the Town Clerk", uploaded="2026-01-10T09:00:00+02:00"),
]

# Attendance: completed meetings are recorded; upcoming ones are not.
_PATTERN_A = ["Present"] * 10 + ["Apology received", "Absent"]
_PATTERN_B = ["Present"] * 11 + ["Apology received"]


def _attendance(pattern):
    return [{"councillorId": c["id"], "status": s} for c, s in zip(COUNCILLORS, pattern)]


ATTENDANCE: dict[str, list[dict[str, str]]] = {
    "m-2026-10-fc": _attendance(_PATTERN_A),
    "m-2026-08-sp": _attendance(_PATTERN_B),
    "m-2026-07-fc": _attendance(_PATTERN_B),
    "m-2026-04-fc": _attendance(_PATTERN_A),
    "m-2025-12-fc": _attendance(["Present"] * 12),
    "m-2025-10-fc": _attendance(_PATTERN_A),
    "m-2026-12-fgp": _attendance(["Present"] * 12),
}

ANNOUNCEMENTS: list[dict[str, Any]] = [
    {"id": "n1", "date": "2026-12-09", "title": "Revised committee report uploaded",
     "body": "Version 2 of the Finance and General Purposes Committee report has been published for the 17 December Full Council Meeting."},
    {"id": "n2", "date": "2026-12-08", "title": "2027 draft budget estimates available",
     "body": "The 2027 draft budget estimates are now in the meeting pack under agenda item 5."},
    {"id": "n3", "date": "2026-12-01", "title": "Tablet support desk",
     "body": "The ICT office is available from 08:00 on meeting days to help with tablet sign-in (sample announcement)."},
]


def seed() -> dict[str, Any]:
    """Return the full seed as plain JSON-ready data."""
    return {
        "councilName": COUNCIL_NAME,
        "demoUsers": DEMO_USERS,
        "councillors": COUNCILLORS,
        "meetings": MEETINGS,
        "agenda": AGENDA,
        "documents": DOCUMENTS,
        "resolutions": RESOLUTIONS,
        "attendance": ATTENDANCE,
        "announcements": ANNOUNCEMENTS,
    }
