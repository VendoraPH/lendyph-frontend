"use client";

import { useMenuVisibility } from "@/hooks/use-menu-visibility";
import { memberPageParts } from "@/lib/hidden-module-parts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { User, Users, MapPin, Briefcase, CreditCard } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/format";
import type { Borrower, BorrowerLoanSummary, Loan, CoMaker } from "@/types";
import { loanNeedsCoMaker } from "../_lib/co-maker-recommendation";
import { hasMembership } from "../../_lib/member-membership";
import { MembershipCard } from "./membership-card";
import { EcommConsentCard } from "./ecomm-consent-card";
import { NotificationPreferencesCard } from "./notification-preferences-card";
import { PortalAccessCard } from "./portal-access-card";
import { env } from "@/config/env";
import { usePermission } from "@/hooks";
// Constants removed — valid_id_type not in API response

interface OverviewTabProps {
  borrower: Borrower;
  loans: Loan[];
  coMakers: CoMaker[];
  /**
   * The server's loan totals (GET /borrowers/{id}/loan-summary), or null while
   * loading or after a failure. Adding up `loans` here counted drafts, rejected
   * and void applications as money borrowed.
   */
  summary: BorrowerLoanSummary | null;
  /** After the Membership card saves: the member's record as the server answered it. */
  onMembershipSaved: (saved: Borrower) => void;
}

function InfoItem({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-medium">{value || "—"}</p>
    </div>
  );
}

export function OverviewTab({ borrower, loans, coMakers, summary, onMembershipSaved }: OverviewTabProps) {
  const money = (amount: number | undefined) => (amount === undefined ? "—" : formatCurrency(amount));
  const count = (n: number | undefined) => (n === undefined ? "—" : String(n));
  const { can } = usePermission();
  // Menu Visibility: the portal access card and the reminder preferences go
  // while their menus (Member Portal, Loans → Reminders) are hidden.
  const { isHidden } = useMenuVisibility();
  const parts = memberPageParts(isHidden);
  // Members only: an applicant still pending (or rejected) has no portal access to manage.
  const showPortal =
    env.features.memberPortal &&
    parts.portalAccess &&
    can("member_portal:view") &&
    borrower.status !== "pending" &&
    borrower.status !== "rejected";

  // The member's consent to electronic notices belongs to the member, portal
  // or not, so it shows to anyone who can view the member, whatever the
  // Member Portal's switch or Menu Visibility, so a withdrawal can always be
  // recorded.
  const showConsent = can("borrowers:view") && borrower.status !== "pending" && borrower.status !== "rejected";

  const totalCoMakers = coMakers.length;
  const loansNeedingCoMaker = loans.filter(loanNeedsCoMaker).length;

  const spouseName = [borrower.spouse_first_name, borrower.spouse_middle_name, borrower.spouse_last_name]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {/* Personal Details */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <User className="h-4 w-4 text-muted-foreground" />
            Personal Details
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4">
          <InfoItem label="Full Name" value={borrower.full_name} />
          <InfoItem label="Birthdate" value={borrower.birthdate ? formatDate(borrower.birthdate) : undefined} />
          <InfoItem label="Gender" value={borrower.gender ? (borrower.gender === "male" ? "Male" : "Female") : undefined} />
          <InfoItem
            label="Civil Status"
            value={borrower.civil_status ? borrower.civil_status.charAt(0).toUpperCase() + borrower.civil_status.slice(1) : undefined}
          />
          <InfoItem label="Member Code" value={borrower.borrower_code} />
        </CardContent>
      </Card>

      {/* Spouse: shown for a married member, as on the member form. */}
      {borrower.civil_status === "married" && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <Users className="h-4 w-4 text-muted-foreground" />
              Spouse Information
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4">
            <InfoItem label="Full Name" value={spouseName} />
            <InfoItem label="Contact Number" value={borrower.spouse_contact_number} />
            <InfoItem label="Occupation" value={borrower.spouse_occupation} />
          </CardContent>
        </Card>
      )}

      {/* Membership: members only; a pending or rejected registration has none. */}
      {hasMembership(borrower) && <MembershipCard borrower={borrower} onSaved={onMembershipSaved} />}

      {/* Address */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <MapPin className="h-4 w-4 text-muted-foreground" />
            Address
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4">
          <InfoItem label="Address" value={borrower.address} />
          <InfoItem label="Contact Number" value={borrower.contact_number || borrower.phone} />
          <InfoItem label="Email" value={borrower.email} />
          <InfoItem label="Branch" value={borrower.branch?.name} />
        </CardContent>
      </Card>

      {/* Employment */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <Briefcase className="h-4 w-4 text-muted-foreground" />
            Employment & Income
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4">
          <InfoItem label="Employer / Business" value={borrower.employer_or_business} />
          <InfoItem label="Date Hired" value={borrower.date_hired ? formatDate(borrower.date_hired) : undefined} />
          <InfoItem label="Monthly Income" value={borrower.monthly_income ? formatCurrency(Number(borrower.monthly_income)) : undefined} />
        </CardContent>
      </Card>

      {/* Loan Summary */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <CreditCard className="h-4 w-4 text-muted-foreground" />
            Loan Summary
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-muted-foreground">Total Loans</p>
              <p className="text-2xl font-bold">{loans.length}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Total Borrowed</p>
              <p className="text-2xl font-bold">{money(summary?.total_borrowed)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Outstanding</p>
              <p className="text-2xl font-bold text-brand-orange">{money(summary?.total_outstanding)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Current / Completed / Defaulted</p>
              <p className="text-2xl font-bold">
                <span className="text-green-600">{count(summary?.current_loans)}</span>
                {" / "}
                <span className="text-gray-600">{count(summary?.counts.completed)}</span>
                {" / "}
                <span className="text-red-600">{count(summary?.counts.defaulted)}</span>
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Co-Makers</p>
              <p className="text-2xl font-bold">{totalCoMakers}</p>
            </div>
            {loansNeedingCoMaker > 0 && (
              <div>
                <p className="text-xs text-amber-500">Loans Needing Co-Maker</p>
                <p className="text-2xl font-bold text-amber-500">{loansNeedingCoMaker}</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {parts.reminderPreferences && <NotificationPreferencesCard borrowerId={borrower.id} />}

      {showPortal && <PortalAccessCard borrowerId={borrower.id} memberName={borrower.full_name} />}

      {showConsent && <EcommConsentCard borrowerId={borrower.id} />}
    </div>
  );
}
