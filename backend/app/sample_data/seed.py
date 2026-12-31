"""Fictional demonstration data for "Mansa Municipal Council".

Every name, figure and record here is invented for the demo. None of it is an
actual council record. The same data is exported to the frontend's mock mode
by scripts/build_sample_data.py, so the two never drift apart.
"""

from __future__ import annotations

from typing import Any

from app.services.numbering import EXAMPLE_RULES

COUNCIL_NAME = "Mansa Municipal Council"
COUNCIL_CODE = "MMC"  # in reference numbers
CHAMBER = "Council Chamber, Civic Centre"
# The council's committees: (name, reference code, kind). ICT can change them later in Settings.
COMMITTEES: list[tuple[str, str, str]] = [
    ("Finance, Valuation and Commercial Undertaking Committee", "FIN", "Standing"),
    ("Legal Services, Plans, Information Management System, Engineering and Infrastructure Development Committee", "LPE", "Standing"),
    ("Audit Committee", "AUD", "Standing"),
    ("Environmental and Natural Resources Committee", "ENR", "Standing"),
    ("Community Development and Social Services Committee", "CDS", "Standing"),
    ("Health Services Committee", "HLT", "Standing"),
    ("Human Resource Management Committee", "HRM", "Standing"),
    ("Education Services Committee", "EDU", "Standing"),
    ("Constituency Development Fund Committee (CDFC)", "CDF", "Special"),
    ("Disaster Management Committee", "DMC", "Special"),
]

COMMITTEE_ROOM = "Committee Room 2, Civic Centre"

DEMO_USERS: list[dict[str, Any]] = [
    {"id": "cllr-mulenga", "name": "Cllr. Yellow", "role": "councillor", "title": "Councillor, Banana Ward",
     "councillorId": "c04"},
    {"id": "sec-mwale", "name": "Mrs. Blue", "role": "secretary", "title": "Town Clerk", "councillorId": None},
    {"id": "clerk-olive", "name": "Ms. Olive", "role": "clerk", "title": "Committee Clerk", "councillorId": None},
    {"id": "mgmt-siame", "name": "Mr. Brown", "role": "management", "title": "Director of Finance", "councillorId": None},
    {"id": "admin-kalaba", "name": "Mr. White", "role": "admin", "title": "ICT Officer (System Administrator)", "councillorId": None},
]

# Committees (the list lives in app.schemas.models).
FIN = "Finance, Valuation and Commercial Undertaking Committee"
LPE = "Legal Services, Plans, Information Management System, Engineering and Infrastructure Development Committee"
AUD = "Audit Committee"
ENR = "Environmental and Natural Resources Committee"
CDS = "Community Development and Social Services Committee"
HLT = "Health Services Committee"
HRM = "Human Resource Management Committee"
EDU = "Education Services Committee"
CDF = "Constituency Development Fund Committee (CDFC)"
DMC = "Disaster Management Committee"


def _seat(committee: str, role: str) -> dict[str, str]:
    return {"name": committee, "role": role}


COUNCILLORS: list[dict[str, Any]] = [
    {"id": "c01", "name": "Cllr. Green (Mayor)", "ward": "Apple Ward", "prCategory": None,
     "committees": [_seat(DMC, "Member")]},
    {"id": "c02", "name": "Cllr. Red (Deputy Mayor)", "ward": "Mango Ward", "prCategory": None,
     "committees": [_seat(FIN, "Chairperson"), _seat(DMC, "Chairperson")]},
    {"id": "c03", "name": "Cllr. Orange", "ward": "Guava Ward", "prCategory": None,
     "committees": [_seat(LPE, "Member"), _seat(AUD, "Member"), _seat(ENR, "Chairperson"),
                    _seat(HLT, "Vice Chairperson")]},
    {"id": "c04", "name": "Cllr. Yellow", "ward": "Banana Ward", "prCategory": None,
     "committees": [_seat(HRM, "Chairperson"), _seat(FIN, "Member"), _seat(CDF, "Member")]},
    {"id": "c05", "name": "Cllr. Black", "ward": "Pineapple Ward", "prCategory": None,
     "committees": [_seat(LPE, "Vice Chairperson"), _seat(CDF, "Member"), _seat(DMC, "Member"),
                    _seat(EDU, "Member")]},
    {"id": "c06", "name": "Cllr. Pink", "ward": "Lemon Ward", "prCategory": None,
     "committees": [_seat(FIN, "Vice Chairperson"), _seat(HRM, "Member"), _seat(EDU, "Chairperson"),
                    _seat(CDS, "Vice Chairperson"), _seat(HLT, "Member")]},
    {"id": "c07", "name": "Cllr. Grey", "ward": "Peach Ward", "prCategory": None,
     "committees": [_seat(LPE, "Chairperson"), _seat(ENR, "Vice Chairperson")]},
    {"id": "c08", "name": "Cllr. Purple", "ward": "Pawpaw Ward", "prCategory": None,
     "committees": [_seat(HRM, "Vice Chairperson"), _seat(DMC, "Vice Chairperson"), _seat(HLT, "Chairperson"),
                    _seat(CDS, "Member")]},
    {"id": "c09", "name": "Cllr. Silver", "ward": "Grape Ward", "prCategory": None,
     "committees": [_seat(LPE, "Member"), _seat(AUD, "Chairperson"), _seat(FIN, "Member"),
                    _seat(HLT, "Member")]},
    {"id": "c10", "name": "Cllr. Gold", "ward": "Avocado Ward", "prCategory": None,
     "committees": [_seat(CDF, "Chairperson"), _seat(AUD, "Vice Chairperson"), _seat(FIN, "Member"),
                    _seat(ENR, "Member")]},
    {"id": "c11", "name": "Cllr. Violet", "ward": "Cherry Ward", "prCategory": None,
     "committees": [_seat(LPE, "Member"), _seat(CDS, "Chairperson"), _seat(ENR, "Member"),
                    _seat(EDU, "Member")]},
    {"id": "c12", "name": "Cllr. Indigo", "ward": "Plum Ward", "prCategory": None,
     "committees": [_seat(LPE, "Member"), _seat(HRM, "Member"), _seat(AUD, "Member"),
                    _seat(CDF, "Vice Chairperson"), _seat(EDU, "Vice Chairperson"), _seat(CDS, "Member")]},
    # Proportional representation: at least one seat each for women, youth and persons with disabilities.
    {"id": "c13", "name": "Cllr. Teal", "ward": None, "prCategory": "Women",
     "committees": [_seat(HLT, "Member"), _seat(FIN, "Member")]},
    {"id": "c14", "name": "Cllr. Lime", "ward": None, "prCategory": "Youth",
     "committees": [_seat(EDU, "Member"), _seat(ENR, "Member")]},
    {"id": "c15", "name": "Cllr. Maroon", "ward": None, "prCategory": "Persons with disabilities",
     "committees": [_seat(CDS, "Member"), _seat(LPE, "Member")]},
]

# Made up: 0900 is not a Zambian mobile prefix and example.com never receives mail.
# Kept apart from COUNCILLORS because every signed-in user can read that list.
COUNCILLOR_CONTACTS = {
    c["id"]: {
        "phone": f"0900 000 0{c['id'][1:]}",
        "email": f"{c['name'].split()[1].lower()}@example.com",
    }
    for c in COUNCILLORS
}


def _item(n, councillor, kind, name, issued, returned=None, note=""):
    return {"id": f"e{n:02d}", "councillorId": councillor, "kind": kind, "name": name, "serialNumber": f"SAMPLE-{n:03d}",
            "assetNumber": f"MMC/ICT/{n:03d}", "issuedOn": issued, "returnedOn": returned, "note": note}


EQUIPMENT: list[dict[str, Any]] = [
    _item(1, "c04", "Tablet", "10-inch tablet", "2026-09-07", note="With charger and cover"),
    _item(2, "c04", "SIM card or modem", "Data SIM card", "2026-09-07"),
    _item(3, "c01", "Laptop", "14-inch laptop", "2026-09-07", note="With charger and bag"),
    _item(4, "c02", "Tablet", "10-inch tablet", "2026-09-07"),
    _item(5, "c13", "Tablet", "10-inch tablet", "2026-09-14"),
    _item(6, "c06", "Phone", "Smartphone", "2026-09-14", "2026-11-20", "Screen cracked"),
]


def _meeting(id_, ref, title, type_, date, time, venue, status, description, chair="Cllr. Green (Mayor)", committee=None):
    return {
        "id": id_,
        "reference": ref,
        "title": title,
        "type": type_,
        "committee": committee,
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
    _meeting("m-2026-12-pwd", "MMC/LPE/05/2026", LPE, "Committee Meeting",
             "2026-12-15", "10:00", COMMITTEE_ROOM, "Published",
             "Committee meeting to consider planning applications, building plans and encroachments on road reserves.",
             chair="Cllr. Grey", committee=LPE),
    _meeting("m-2026-12-eng", "MMC/LPE/06/2026", LPE, "Committee Meeting",
             "2026-12-16", "10:00", COMMITTEE_ROOM, "Published",
             "Committee meeting to consider road works progress, the drainage programme and street light maintenance.",
             chair="Cllr. Grey", committee=LPE),
    _meeting("m-2027-01-cdf", "MMC/CDF/01/2027", "Constituency Development Fund Committee (CDFC)", "Committee Meeting",
             "2027-01-14", "09:30", COMMITTEE_ROOM, "Published",
             "Special committee meeting to consider 2027 CDF community project proposals, bursaries and empowerment grants.",
             chair="Cllr. Gold", committee=CDF),
    _meeting("m-2027-01-aen", "MMC/ENR/01/2027", "Environmental and Natural Resources Committee", "Committee Meeting",
             "2027-01-19", "10:00", COMMITTEE_ROOM, "Published",
             "Committee meeting to consider the livestock vaccination programme, tree planting and the protection of streams.",
             chair="Cllr. Orange", committee=ENR),
    _meeting("m-2027-01-leg", "MMC/LPE/01/2027", LPE, "Committee Meeting",
             "2027-01-21", "10:00", COMMITTEE_ROOM, "Published",
             "Committee meeting to consider draft by-laws, title deeds for council land and pending court cases.",
             chair="Cllr. Grey", committee=LPE),
    _meeting("m-2027-01-edu", "MMC/EDU/01/2027", "Education Services Committee", "Committee Meeting",
             "2027-01-26", "10:00", COMMITTEE_ROOM, "Published",
             "Committee meeting to consider pre-school education, adult literacy classes and the condition of primary schools.",
             chair="Cllr. Pink", committee=EDU),
    _meeting("m-2026-12-mgmt", "MMC/MGT/23/2026", "Management Meeting", "Management Meeting",
             "2026-12-21", "14:00", "Town Clerk's Boardroom", "Draft",
             "Internal management meeting to review implementation of council resolutions (draft, not yet circulated).",
             chair="Mrs. Blue (Town Clerk)"),
    _meeting("m-2026-12-fgp", "MMC/FIN/06/2026", "Finance, Valuation and Commercial Undertaking Committee", "Committee Meeting",
             "2026-12-03", "09:30", COMMITTEE_ROOM, "Completed",
             "Committee meeting to consider the 2027 draft budget estimates and the third quarter financial performance report.",
             chair="Cllr. Red (Deputy Mayor)", committee=FIN),
    _meeting("m-2026-11-aud", "MMC/AUD/03/2026", "Audit Committee", "Committee Meeting",
             "2026-11-26", "09:30", COMMITTEE_ROOM, "Completed",
             "Committee meeting to consider the third quarter internal audit report and follow-up on audit queries.",
             chair="Cllr. Silver", committee=AUD),
    _meeting("m-2026-11-hrm", "MMC/HRM/04/2026", "Human Resource Management Committee", "Committee Meeting",
             "2026-11-19", "10:00", COMMITTEE_ROOM, "Completed",
             "Committee meeting to consider the staff establishment, the 2027 training plan and staff welfare.",
             chair="Cllr. Yellow", committee=HRM),
    _meeting("m-2026-11-hlt", "MMC/HLT/04/2026", "Health Services Committee", "Committee Meeting",
             "2026-11-17", "10:00", COMMITTEE_ROOM, "Completed",
             "Committee meeting to consider refuse collection, inspection of food premises and cholera prevention.",
             chair="Cllr. Purple", committee=HLT),
    _meeting("m-2026-11-cds", "MMC/CDS/04/2026", "Community Development and Social Services Committee", "Committee Meeting",
             "2026-11-10", "10:00", COMMITTEE_ROOM, "Completed",
             "Committee meeting to consider markets, recreation grounds and community development programmes.",
             chair="Cllr. Violet", committee=CDS),
    _meeting("m-2026-11-dmc", "MMC/DMC/02/2026", "Disaster Management Committee", "Committee Meeting",
             "2026-11-12", "14:00", COMMITTEE_ROOM, "Completed",
             "Special committee meeting on preparations for the 2026/2027 rainy season.",
             chair="Cllr. Red (Deputy Mayor)", committee=DMC),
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
    _item(FC, 2, "Confirmation of previous minutes", "Minutes of the Ordinary Council Meeting held on 29 October 2026, for confirmation.", "Office of the Town Clerk", "Town Clerk", related=["r-2026-10-01", "r-2026-10-02"]),
    _item(FC, 3, "Matters arising", "Progress on resolutions of the previous meeting.", "Office of the Town Clerk", "Town Clerk", related=["r-2026-10-01"]),
    _item(FC, 4, "Reports from committees", "Report of the Finance, Valuation and Commercial Undertaking Committee held on 03 December 2026.", "Finance", "Chairperson, Finance, Valuation and Commercial Undertaking Committee", related=["r-2026-12-fgp-01"]),
    _item(FC, 5, "Finance and budget matters: 2027 draft budget estimates", "Presentation of the 2027 draft revenue and expenditure estimates for consideration.", "Finance", "Director of Finance"),
    _item(FC, 6, "Departmental reports", "Quarterly reports from Engineering Services and Public Health.", "Engineering Services", "Director of Engineering Services"),
    _item(FC, 7, "Planning and development matters", f"Planning applications recommended by the {LPE}.", "Planning and Development", "Director of Planning"),
    _item(FC, 8, "Motions and notices of motion", "Notice of motion on extending market trading hours (Cllr. Pink).", "Legal Services", "Cllr. Pink"),
    _item(FC, 9, "Any other business", "Matters admitted by the Chair.", "Office of the Town Clerk", "His Worship the Mayor"),
    _item(FC, 10, "Closing", "Closing remarks and prayer.", "Office of the Town Clerk", "His Worship the Mayor"),
    # Planning Committee (upcoming)
    _item("m-2026-12-pwd", 1, "Planning applications", "Applications for change of land use and building plans.", "Planning and Development", "Director of Planning"),
    _item("m-2026-12-pwd", 2, "Building plan approvals", "Building plans recommended for approval since the last meeting.", "Planning and Development", "Director of Planning"),
    _item("m-2026-12-pwd", 3, "Encroachments on road reserves", "Structures built on road reserves in Peach and Cherry Wards.", "Planning and Development", "Director of Planning"),
    # Engineering Committee (upcoming)
    _item("m-2026-12-eng", 1, "Township roads programme progress", "Progress on the 2026 township roads rehabilitation programme.", "Engineering Services", "Director of Engineering Services", related=["r-2026-04-01"]),
    _item("m-2026-12-eng", 2, "Drainage works update", "Update on emergency drainage works funded by the supplementary budget.", "Engineering Services", "Director of Engineering Services", related=["r-2026-08-01"]),
    _item("m-2026-12-eng", 3, "Street light maintenance", "Maintenance plan for the solar street lights on the main township roads.", "Engineering Services", "Director of Engineering Services", related=["r-2026-07-01"]),
    # Constituency Development Fund Committee (upcoming)
    _item("m-2027-01-cdf", 1, "2027 CDF community project proposals", "Proposals from Banana, Mango and Plum Wards, including boreholes and a market shelter.", "Planning and Development", "District Planning Officer"),
    _item("m-2027-01-cdf", 2, "Secondary school bursaries", "Applications for CDF bursaries for the 2027 school year.", "Housing and Social Services", "Director of Housing and Social Services"),
    _item("m-2027-01-cdf", 3, "Empowerment grants and loans", "Applications from youth and women's groups.", "Housing and Social Services", "Director of Housing and Social Services"),
    # Environmental and Natural Resources Committee (upcoming)
    _item("m-2027-01-aen", 1, "Livestock vaccination programme", "Dates and dip tanks for the 2027 vaccination programme.", "Public Health", "Director of Public Health"),
    _item("m-2027-01-aen", 2, "Tree planting", "Tree planting in Guava, Peach and Avocado Wards during the rainy season.", "Planning and Development", "Director of Planning"),
    _item("m-2027-01-aen", 3, "Protection of streams", "Gardening and sand mining along stream banks.", "Public Health", "Director of Public Health"),
    # Legal Services Committee (upcoming)
    _item("m-2027-01-leg", 1, "Draft by-laws on food premises", "Revised draft by-laws requested by Council in April 2026.", "Legal Services", "Director of Legal Services", related=["r-2026-04-02"]),
    _item("m-2027-01-leg", 2, "Title deeds for council land", "Progress on securing title deeds for council properties.", "Legal Services", "Director of Legal Services"),
    _item("m-2027-01-leg", 3, "Pending court cases", "Status of cases for and against the Council.", "Legal Services", "Director of Legal Services"),
    # Education Services Committee (upcoming)
    _item("m-2027-01-edu", 1, "Pre-school education", "Enrolment at council pre-schools for the 2027 school year.", "Housing and Social Services", "Director of Housing and Social Services"),
    _item("m-2027-01-edu", 2, "Adult literacy classes", "Proposed literacy classes at community halls.", "Housing and Social Services", "Director of Housing and Social Services"),
    _item("m-2027-01-edu", 3, "Condition of primary schools", "Schools in need of desks and repairs.", "Housing and Social Services", "Director of Housing and Social Services"),
    # Health Services Committee (completed)
    _item("m-2026-11-hlt", 1, "Refuse collection", "Performance of the twice-weekly refuse collection schedule.", "Public Health", "Director of Public Health", status="Discussed", related=["r-2026-10-02"]),
    _item("m-2026-11-hlt", 2, "Cholera prevention", "Water testing and public information before the rains.", "Public Health", "Director of Public Health", status="Discussed", related=["r-2026-11-hlt-01"]),
    _item("m-2026-11-hlt", 3, "Inspection of food premises", "Results of inspections from July to September 2026.", "Public Health", "Director of Public Health", status="Discussed"),
    # Community Development and Social Services Committee (completed)
    _item("m-2026-11-cds", 1, "Market management", "Allocation of stalls at Chisokone Market after rehabilitation.", "Housing and Social Services", "Director of Housing and Social Services", status="Discussed", related=["r-2026-11-cds-01"]),
    _item("m-2026-11-cds", 2, "Recreation grounds", "Upkeep of community halls and sports grounds.", "Housing and Social Services", "Director of Housing and Social Services", status="Discussed"),
    _item("m-2026-11-cds", 3, "Youth and women's groups", "Support to registered community groups.", "Housing and Social Services", "Director of Housing and Social Services", status="Discussed"),
    # Audit Committee (completed)
    _item("m-2026-11-aud", 1, "Third quarter internal audit report", "Findings of the internal audit for July to September 2026.", "Finance", "Chief Internal Auditor", status="Discussed"),
    _item("m-2026-11-aud", 2, "Follow-up on audit queries", "Progress on queries raised in the last external audit.", "Finance", "Director of Finance", status="Discussed"),
    _item("m-2026-11-aud", 3, "Fixed asset register", "Verification of council vehicles, plant and buildings.", "Finance", "Director of Finance", status="Discussed", related=["r-2026-11-aud-01"]),
    # Human Resource Management Committee (completed)
    _item("m-2026-11-hrm", 1, "Staff establishment", "Vacant and frozen positions across departments.", "Human Resources and Administration", "Director of Human Resources", status="Discussed", related=["r-2026-11-hrm-01"]),
    _item("m-2026-11-hrm", 2, "2027 staff training plan", "Proposed training for council staff in 2027.", "Human Resources and Administration", "Director of Human Resources", status="Discussed"),
    _item("m-2026-11-hrm", 3, "Staff welfare", "Report on the staff medical scheme and housing allowance arrears.", "Human Resources and Administration", "Director of Human Resources", status="Deferred"),
    # Disaster Management Committee (completed)
    _item("m-2026-11-dmc", 1, "Rainy season preparedness", "Readiness of drains, culverts and evacuation centres.", "Engineering Services", "Director of Engineering Services", status="Discussed", related=["r-2026-11-dmc-01"]),
    _item("m-2026-11-dmc", 2, "Flood-prone areas", "Households at risk in Guava and Grape Wards.", "Public Health", "Director of Public Health", status="Discussed"),
    # Management meeting (draft)
    _item("m-2026-12-mgmt", 1, "Review of outstanding council resolutions", "Department-by-department review of overdue resolutions.", "Office of the Town Clerk", "Town Clerk", status="Draft"),
    _item("m-2026-12-mgmt", 2, "Year-end staff leave schedule", "Approval of the year-end leave roster.", "Human Resources and Administration", "Director of Human Resources", status="Draft"),
    # Finance, Valuation and Commercial Undertaking Committee (completed)
    _item("m-2026-12-fgp", 1, "2027 draft budget estimates", "Consideration of the 2027 draft budget estimates.", "Finance", "Director of Finance", status="Discussed", related=["r-2026-12-fgp-01"]),
    _item("m-2026-12-fgp", 2, "Third quarter financial performance report", "Revenue collection and expenditure against budget, July to September 2026.", "Finance", "Director of Finance", status="Discussed"),
    # Ordinary Council, October 2026
    _item("m-2026-10-fc", 1, "Confirmation of previous minutes", "Minutes of the Ordinary Council Meeting held on 30 July 2026.", "Office of the Town Clerk", "Town Clerk", status="Discussed"),
    _item("m-2026-10-fc", 2, "Market rehabilitation", "Report on the rehabilitation of Chisokone Market stalls.", "Housing and Social Services", "Director of Housing and Social Services", status="Discussed", related=["r-2026-10-01"]),
    _item("m-2026-10-fc", 3, "Solid waste management", "Report on refuse collection coverage and the proposed new collection schedule.", "Public Health", "Director of Public Health", status="Discussed", related=["r-2026-10-02"]),
    _item("m-2026-10-fc", 4, "Staff establishment", "Filling of vacant positions in the Engineering Services department.", "Human Resources and Administration", "Director of Human Resources", status="Deferred", related=["r-2026-10-03"]),
    # Special Council, August 2026
    _item("m-2026-08-sp", 1, "2026 supplementary budget for emergency drainage works", "Consideration of a supplementary budget following flooding in Guava and Grape Wards.", "Finance", "Director of Finance", status="Discussed", related=["r-2026-08-01"]),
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
        "kind": "Recommendation" if "Committee RECOMMENDS" in wording else "Resolution",
        "councilDecision": None,
        "councilMeetingId": None,
        "proposedBy": proposed,
        "secondedBy": seconded,
        "progressNotes": notes or [],
    }


RESOLUTIONS: list[dict[str, Any]] = [
    _res("r-2026-12-fgp-01", "FIN/06/2026/01", "m-2026-12-fgp", "m-2026-12-fgp-a01",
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
         "That Council APPROVES a supplementary budget for emergency drainage works in Guava and Grape Wards, and DIRECTS the Director of Engineering Services to complete the works before the onset of the 2026/2027 rains.",
         "Engineering Services", "2026-08-14", "2026-11-30", "In progress", proposed="c03", seconded="c09",
         notes=[_note("2026-09-15", "Contractor mobilised in Guava Ward.", "Engineering Services"),
                _note("2026-11-25", "Guava Ward works 90% complete; Grape Ward works 55% complete.", "Engineering Services")]),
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
    _res("r-2026-11-aud-01", "AUD/03/2026/01", "m-2026-11-aud", "m-2026-11-aud-a03",
         "Update of the fixed asset register",
         "That the Committee DIRECTS the Director of Finance to complete the verification of council assets and update the fixed asset register.",
         "Finance", "2026-11-26", "2027-03-31", "In progress", proposed="c12", seconded="c03",
         notes=[_note("2026-12-08", "Vehicles and plant verified; buildings in progress.", "Finance")]),
    _res("r-2026-11-hrm-01", "HRM/04/2026/01", "m-2026-11-hrm", "m-2026-11-hrm-a01",
         "Filling of critical vacant positions",
         "That the Committee RECOMMENDS to Council the filling of six critical vacant positions in Engineering Services and Public Health, subject to Treasury authority.",
         "Human Resources and Administration", "2026-11-19", "2027-02-28", "Pending", proposed="c06", seconded="c04"),
    _res("r-2026-11-hlt-01", "HLT/04/2026/01", "m-2026-11-hlt", "m-2026-11-hlt-a02",
         "Water testing before the rains",
         "That the Committee DIRECTS the Director of Public Health to test all communal water points in Guava and Grape Wards every month during the rainy season.",
         "Public Health", "2026-11-17", "2027-04-30", "In progress", proposed="c03", seconded="c09"),
    _res("r-2026-11-cds-01", "CDS/04/2026/01", "m-2026-11-cds", "m-2026-11-cds-a01",
         "Allocation of rehabilitated market stalls",
         "That the Committee RECOMMENDS to Council that former stall holders at Chisokone Market be given first priority in the allocation of rehabilitated stalls.",
         "Housing and Social Services", "2026-11-10", "2027-03-31", "Pending", proposed="c06", seconded="c12"),
    _res("r-2026-11-dmc-01", "DMC/02/2026/01", "m-2026-11-dmc", "m-2026-11-dmc-a01",
         "Clearing of drains before the rains",
         "That the Committee DIRECTS the Director of Engineering Services to clear all primary drains in Guava and Grape Wards before 15 December 2026.",
         "Engineering Services", "2026-11-12", "2026-12-15", "In progress", proposed="c05", seconded="c08",
         notes=[_note("2026-12-05", "Guava Ward drains cleared; Grape Ward 60% done.", "Engineering Services")]),
]


def _doc(id_, meeting_id, agenda_item_id, title, category, file_name, *, status="Published", version=1,
         group=None, department=None, description="", uploaded="2026-12-08T10:00:00+02:00",
         by="Mrs. Blue", budget_year=None, budget_type=None, figure=None):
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
    _doc("d-fc-fgp-report-v1", FC, f"{FC}-a04", "Report of the Finance, Valuation and Commercial Undertaking Committee", "Committee report", "fgp-report-dec-2026-v1.pdf",
         status="Superseded", group="g-fc-fgp-report", department="Finance", uploaded="2026-12-05T15:00:00+02:00",
         description="First issue. Superseded by version 2."),
    _doc("d-fc-fgp-report-v2", FC, f"{FC}-a04", "Report of the Finance, Valuation and Commercial Undertaking Committee", "Committee report", "fgp-report-dec-2026-v2.pdf",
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
    # --- Planning Committee
    _doc("d-pwd-agenda", "m-2026-12-pwd", None, f"Agenda: {LPE}", "Agenda", "pwd-dec-2026-agenda.pdf",
         department="Planning and Development", uploaded="2026-12-08T09:00:00+02:00"),
    _doc("d-pwd-roads", "m-2026-12-eng", "m-2026-12-eng-a01", "Township Roads Programme Progress Report", "Project report", "roads-progress-dec-2026.pdf",
         department="Engineering Services", uploaded="2026-12-09T10:00:00+02:00"),
    # --- Engineering Committee
    _doc("d-eng-agenda", "m-2026-12-eng", None, f"Agenda: {LPE}", "Agenda", "eng-dec-2026-agenda.pdf",
         department="Engineering Services", uploaded="2026-12-09T11:00:00+02:00"),
    # --- Constituency Development Fund Committee
    _doc("d-cdf-agenda", "m-2027-01-cdf", None, "Agenda: Constituency Development Fund Committee (CDFC)", "Agenda", "cdf-jan-2027-agenda.pdf",
         department="Planning and Development", uploaded="2026-12-10T09:00:00+02:00"),
    _doc("d-cdf-projects", "m-2027-01-cdf", "m-2027-01-cdf-a01", "2027 CDF Community Project Proposals", "Project report", "cdf-projects-2027.pdf",
         department="Planning and Development", description="Community projects proposed by wards for 2027 CDF funding.",
         uploaded="2026-12-10T09:10:00+02:00"),
    # --- Environmental and Natural Resources Committee
    _doc("d-aen-agenda", "m-2027-01-aen", None, "Agenda: Environmental and Natural Resources Committee", "Agenda", "aen-jan-2027-agenda.pdf",
         department="Public Health", uploaded="2026-12-10T09:00:00+02:00"),
    # --- Legal Services Committee
    _doc("d-leg-agenda", "m-2027-01-leg", None, f"Agenda: {LPE}", "Agenda", "leg-jan-2027-agenda.pdf",
         department="Legal Services", uploaded="2026-12-10T09:00:00+02:00"),
    # --- Education Services Committee
    _doc("d-edu-agenda", "m-2027-01-edu", None, "Agenda: Education Services Committee", "Agenda", "edu-jan-2027-agenda.pdf",
         department="Housing and Social Services", uploaded="2026-12-10T09:00:00+02:00"),
    # --- Health Services Committee
    _doc("d-hlt-agenda", "m-2026-11-hlt", None, "Agenda: Health Services Committee", "Agenda", "hlt-nov-2026-agenda.pdf",
         department="Public Health", uploaded="2026-11-10T09:00:00+02:00"),
    # --- Community Development and Social Services Committee
    _doc("d-cds-agenda", "m-2026-11-cds", None, "Agenda: Community Development and Social Services Committee", "Agenda", "cds-nov-2026-agenda.pdf",
         department="Housing and Social Services", uploaded="2026-11-03T09:00:00+02:00"),
    # --- Audit Committee
    _doc("d-aud-agenda", "m-2026-11-aud", None, "Agenda: Audit Committee", "Agenda", "aud-nov-2026-agenda.pdf",
         department="Finance", uploaded="2026-11-19T09:00:00+02:00"),
    _doc("d-aud-report", "m-2026-11-aud", "m-2026-11-aud-a01", "Third Quarter 2026 Internal Audit Report", "Departmental report", "internal-audit-q3-2026.pdf",
         department="Finance", uploaded="2026-11-19T09:10:00+02:00"),
    _doc("d-aud-minutes", "m-2026-11-aud", None, "Draft minutes: Audit Committee, 26 November 2026", "Draft minutes", "aud-minutes-nov-2026.pdf",
         department="Finance", uploaded="2026-12-01T09:00:00+02:00"),
    # --- Human Resource Management Committee
    _doc("d-hrm-agenda", "m-2026-11-hrm", None, "Agenda: Human Resource Management Committee", "Agenda", "hrm-nov-2026-agenda.pdf",
         department="Human Resources and Administration", uploaded="2026-11-12T09:00:00+02:00"),
    _doc("d-hrm-establishment", "m-2026-11-hrm", "m-2026-11-hrm-a01", "Staff Establishment Report, November 2026", "Departmental report", "staff-establishment-nov-2026.pdf",
         department="Human Resources and Administration", uploaded="2026-11-12T09:10:00+02:00"),
    _doc("d-hrm-minutes", "m-2026-11-hrm", None, "Draft minutes: Human Resource Management Committee, 19 November 2026", "Draft minutes", "hrm-minutes-nov-2026.pdf",
         department="Human Resources and Administration", uploaded="2026-11-24T09:00:00+02:00"),
    # --- Disaster Management Committee
    _doc("d-dmc-agenda", "m-2026-11-dmc", None, "Agenda: Disaster Management Committee", "Agenda", "dmc-nov-2026-agenda.pdf",
         department="Office of the Town Clerk", uploaded="2026-11-05T09:00:00+02:00"),
    _doc("d-dmc-plan", "m-2026-11-dmc", "m-2026-11-dmc-a01", "2026/2027 Rainy Season Preparedness Plan", "Departmental report", "rainy-season-plan-2026.pdf",
         department="Engineering Services", uploaded="2026-11-05T09:10:00+02:00"),
    # --- Management meeting (draft)
    _doc("d-mgmt-agenda", "m-2026-12-mgmt", None, "Draft agenda: Management Meeting", "Agenda", "mgmt-dec-2026-agenda.pdf",
         status="Draft", department="Office of the Town Clerk", uploaded="2026-12-09T15:00:00+02:00"),
    # --- Finance, Valuation and Commercial Undertaking Committee
    _doc("d-fgp-minutes", "m-2026-12-fgp", None, "Draft minutes: Finance, Valuation and Commercial Undertaking Committee, 03 December 2026", "Draft minutes",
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


def _members_present(committee, absent=()):
    members = [c for c in COUNCILLORS if any(seat["name"] == committee for seat in c["committees"])]
    return [{"councillorId": c["id"], "status": "Apology received" if c["id"] in absent else "Present"} for c in members]


def _attendance(pattern):
    return [{"councillorId": c["id"], "status": s} for c, s in zip(COUNCILLORS, pattern)]


ATTENDANCE: dict[str, list[dict[str, str]]] = {
    "m-2026-10-fc": _attendance(_PATTERN_A + ["Present"] * 3),
    "m-2026-08-sp": _attendance(_PATTERN_B),
    "m-2026-07-fc": _attendance(_PATTERN_B),
    "m-2026-04-fc": _attendance(_PATTERN_A),
    "m-2025-12-fc": _attendance(["Present"] * 12),
    "m-2025-10-fc": _attendance(_PATTERN_A),
    "m-2026-12-fgp": _members_present(FIN),
    "m-2026-11-aud": _members_present(AUD),
    "m-2026-11-hrm": _members_present(HRM, absent=("c08",)),
    "m-2026-11-hlt": _members_present(HLT),
    "m-2026-11-cds": _members_present(CDS, absent=("c08",)),
    "m-2026-11-dmc": _members_present(DMC),
}



def _minutes(meeting_id, reference, status, opened, closed, in_attendance, opening, matters_arising, notes, other, closing, confirmed_on=None, signed_by=None):
    return {
        "meetingId": meeting_id, "reference": reference, "status": status, "openedAt": opened, "closedAt": closed, "inAttendance": in_attendance,
        "opening": opening, "mattersArising": matters_arising, "itemNotes": {f"{meeting_id}-a{n:02d}": text for n, text in notes.items()},
        "otherBusiness": other, "closing": closing, "confirmedOn": confirmed_on, "signedBy": signed_by, "version": 1,
        "updatedAt": "2026-12-04T10:00:00+02:00", "updatedBy": "Ms. Olive",
    }


MINUTES: list[dict[str, Any]] = [
    _minutes("m-2026-12-fgp", "MMC/FIN/MIN/06/2026", "Circulated", "09:30", "11:45", "Director of Finance\nChief Internal Auditor\nCommittee Clerk",
             "The Chairperson called the meeting to order and the notice of meeting was read. No interest was declared.",
             "There were no matters arising.",
             {1: "The Director of Finance presented the 2027 draft budget estimates for the consideration of the Committee.\n\n"
                 "Members observed that the estimate for market fees was higher than collections in 2026 and asked for it to be revised.",
              2: "The Director of Finance reported on revenue and expenditure for July to September 2026. The report was noted."},
             "There was no other business.", "There being no other business, the Chairperson closed the meeting."),
    _minutes("m-2026-11-hrm", "MMC/HRM/MIN/04/2026", "Confirmed", "10:00", "12:10", "Director of Human Resources\nCommittee Clerk",
             "The Chairperson called the meeting to order and the notice of meeting was read. No interest was declared.",
             "There were no matters arising.",
             {1: "The Director of Human Resources reported on vacant and frozen positions. Members were concerned that critical positions had been vacant for over a year.",
              2: "The proposed training plan for 2027 was presented and noted.",
              3: "The item was deferred to the next meeting to allow the Director to bring up-to-date figures."},
             "There was no other business.", "There being no other business, the Chairperson closed the meeting.",
             confirmed_on="2026-12-10", signed_by="Cllr. Yellow, Chairperson"),
]

ANNOUNCEMENTS: list[dict[str, Any]] = [
    {"id": "n1", "date": "2026-12-09", "title": "Revised committee report uploaded",
     "body": "Version 2 of the Finance, Valuation and Commercial Undertaking Committee report has been published for the 17 December Full Council Meeting."},
    {"id": "n2", "date": "2026-12-08", "title": "2027 draft budget estimates available",
     "body": "The 2027 draft budget estimates are now in the meeting pack under agenda item 5."},
    {"id": "n3", "date": "2026-12-01", "title": "Tablet support desk",
     "body": "The ICT office is available from 08:00 on meeting days to help with tablet sign-in (sample announcement)."},
]


EVENTS: list[dict[str, Any]] = [
    {"id": "ev-new-year", "title": "New Year's Day", "kind": "Public holiday", "startDate": "2027-01-01", "endDate": None,
     "startTime": None, "endTime": None, "venue": "", "description": ""},
    {"id": "ev-cdf-papers", "title": "Last day for CDF Committee papers", "kind": "Deadline", "startDate": "2027-01-07", "endDate": None,
     "startTime": None, "endTime": None, "venue": "", "description": "Departments send papers for the January meeting to the Committee Clerk."},
    {"id": "ev-tablet-training", "title": "Tablet training for councillors", "kind": "Training or workshop", "startDate": "2027-01-20", "endDate": "2027-01-21",
     "startTime": "09:00", "endTime": "12:30", "venue": "Council Chamber, Civic Centre", "description": "Reading meeting packs and signing in to meetings."},
    {"id": "ev-youth-day", "title": "Youth Day", "kind": "Public holiday", "startDate": "2027-03-12", "endDate": None,
     "startTime": None, "endTime": None, "venue": "", "description": ""},
]


# People who attend without a vote.
OTHERS: dict[str, list[dict[str, str]]] = {
    "CDF": [{"name": "Mr. Amber", "position": "Community representative"}, {"name": "Ms. Coral", "position": "Community representative"}],
    "FIN": [{"name": "Mr. Brown", "position": "Director of Finance"}],
}

COMMITTEE_TERMS: list[dict[str, Any]] = [
    {"id": f"t-{code}-{c['id']}", "committeeCode": code, "councillorId": c["id"], "role": seat["role"], "startedOn": "2026-09-01", "endedOn": None}
    for c in COUNCILLORS for seat in c["committees"] for name, code, _ in COMMITTEES if name == seat["name"]
]


def _issued(record_type: str, reference: str, series: str, number: str, meeting: dict[str, Any], record_id: str) -> dict[str, Any]:
    return {"id": f"n-{record_type.lower()}-{record_id}", "recordType": record_type, "series": series, "number": int(number), "reference": reference,
            "date": meeting["date"], "meetingId": meeting["id"], "recordId": record_id, "issuedAt": meeting["createdAt"], "voidedAt": None, "voidReason": None}


def _register() -> list[dict[str, Any]]:
    """The numbers on the sample records, read back from their references."""
    meetings = {m["id"]: m for m in sorted(MEETINGS, key=lambda m: m["date"])}
    return [
        *(_issued("Meeting", m["reference"], m["reference"].split("/")[1], m["reference"].split("/")[2], m, m["id"]) for m in meetings.values()),
        *(_issued("Minutes", m["reference"], m["reference"].split("/")[1], m["reference"].split("/")[3], meetings[m["meetingId"]], m["meetingId"]) for m in MINUTES),
        *(_issued("Resolution", r["reference"], r["reference"].split("/")[0], r["reference"].split("/")[3], meetings[r["meetingId"]], r["id"])
          for r in reversed(RESOLUTIONS)),
    ]


# These committees' earlier minutes are on paper, so the app carries on from there.
NUMBERING_STARTS = [{"recordType": "Minutes", "series": series, "period": "2026-01", "number": number}
                    for series, number in (("AUD", 3), ("HLT", 4), ("CDS", 4), ("DMC", 2), ("LPE", 5))]


def seed() -> dict[str, Any]:
    """Return the full seed as plain JSON-ready data."""
    return {
        "councilName": COUNCIL_NAME,
        "councilCode": COUNCIL_CODE,
        "demoUsers": DEMO_USERS,
        "committees": [{"name": n, "code": c, "kind": k, "description": "", "clerk": "Ms. Olive", "quorum": None, "active": True,
                        "others": OTHERS.get(c, [])} for n, c, k in COMMITTEES],
        "committeeTerms": COMMITTEE_TERMS,
        "numberingRules": EXAMPLE_RULES,
        "numberingStarts": NUMBERING_STARTS,
        "numberingChanges": [],
        "issuedNumbers": _register(),
        "councillors": COUNCILLORS,
        "councillorContacts": COUNCILLOR_CONTACTS,
        "equipment": EQUIPMENT,
        "meetings": MEETINGS,
        "agenda": AGENDA,
        "documents": DOCUMENTS,
        "resolutions": RESOLUTIONS,
        "attendance": ATTENDANCE,
        "minutes": MINUTES,
        "announcements": ANNOUNCEMENTS,
        "events": EVENTS,
    }
