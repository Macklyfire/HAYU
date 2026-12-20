          <div className="text-xs text-slate-400 mb-1">{np ? "अवस्था" : "Status"}</div>
          <div className="flex flex-wrap gap-1 text-xs">
            {[...TENDER_STATUSES].map((s) => (
              <Button
                key={s}
                variant={statusFilter === s ? "default" : "ghost"}
                size="sm"
                className="h-6 px-2 text-xs"
                onClick={() => setStatusFilter(s as TenderStatus)}
                >{statusLabels[s]}</Button>
            ))}
            {/* "All" / "सबै" filter button, rendered separately outside the status map */}
            <Button
              variant={statusFilter === "all" ? "default" : "ghost"}
              size="sm"
              className="h-6 px-2 text-xs"
              onClick={() => setStatusFilter("all")}
              >{np ? "सबै" : "All"}</Button>
          </div>