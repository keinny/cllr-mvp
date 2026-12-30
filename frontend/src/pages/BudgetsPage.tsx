import { useSearchParams } from "react-router";
import { Wallet } from "lucide-react";
import { useApp } from "../app/AppContext";
import { Badge, EmptyState, ErrorBlock, LoadingBlock, Notice, PageHeader } from "../components/ui";
import { DocumentRow } from "../features/shared";
import { formatZmw } from "../lib/format";
import { useAsync } from "../lib/useAsync";
import { BUDGET_TYPES, type BudgetType } from "../types";

/** A document-centred reference library. No accounting is done here. */
export function BudgetsPage() {
  const { api, council } = useApp();
  const [params, setParams] = useSearchParams();
  const year = params.get("year") ? Number(params.get("year")) : "";
  const type = (params.get("type") ?? "") as BudgetType | "";

  const state = useAsync(async () => {
    const [budget, financial] = await Promise.all([api.listDocuments({ category: "Budget" }), api.listDocuments({ category: "Financial report" })]);
    const projects = (await api.listDocuments({ category: "Project report" })).filter((d) => d.budgetType);
    return [...budget, ...financial, ...projects].filter((d) => d.budgetType);
  }, [api]);

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const docs = (state.data ?? []).filter((d) => (!year || d.budgetYear === year) && (!type || d.budgetType === type));
  const years = [...new Set((state.data ?? []).map((d) => d.budgetYear).filter(Boolean))].sort().reverse() as number[];
  const groups = BUDGET_TYPES.map((t) => ({ type: t, docs: docs.filter((d) => d.budgetType === t) })).filter((g) => g.docs.length);

  return (
    <>
      <PageHeader
        title="Budgets and financial papers"
        crumbs={[{ label: "Home", to: "/" }, { label: "Budgets" }]}
        description="Approved and supplementary budgets, allocations, estimates and financial reports presented to Council."
      />
      <div className="mb-5">
        <Notice>
          Figures shown here are <strong>fictional demonstration amounts</strong> in Zambian Kwacha (ZMW). The approved figures are always those in the papers
          adopted by Council.
        </Notice>
      </div>
      <section aria-label="Filters" className="card mb-6 grid gap-3 p-4 sm:grid-cols-2">
        <div>
          <label htmlFor="byear" className="label">
            Budget year
          </label>
          <select id="byear" className="field" value={year} onChange={(e) => set("year", e.target.value)}>
            <option value="">All years</option>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="btype" className="label">
            Type of paper
          </label>
          <select id="btype" className="field" value={type} onChange={(e) => set("type", e.target.value)}>
            <option value="">All types</option>
            {BUDGET_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
      </section>

      {state.loading && !state.data && <LoadingBlock rows={5} />}
      {state.error && <ErrorBlock message={state.error} onRetry={state.reload} />}
      {state.data && groups.length === 0 && <EmptyState icon={<Wallet />} title="No budget papers match these filters" />}
      <div className="space-y-7">
        {groups.map((g) => (
          <section key={g.type} aria-labelledby={`g-${g.type}`}>
            <h2 id={`g-${g.type}`} className="mb-2 text-lg font-bold text-navy-900">
              {g.type}
            </h2>
            <div className="space-y-2">
              {g.docs.map((d) => (
                <div key={d.id} className="space-y-1">
                  <DocumentRow doc={d} to={`/documents/${d.id}`} />
                  <p className="flex flex-wrap items-center gap-2 px-1 text-sm text-muted">
                    <Badge>{d.budgetYear}</Badge>
                    {d.department && <span>{council.words(d.department)}</span>}
                    {d.demoFigureZmw ? <span>· Illustrative total: {formatZmw(d.demoFigureZmw)} (fictional)</span> : null}
                  </p>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
