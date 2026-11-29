# Statistical methodology

## Reporting perspectives

The FAOSTAT Detailed Trade Matrix (TM) records a reporter, partner, trade direction, commodity, year and measure. Imports run from partner to reporter; exports run from reporter to partner. Only one reporter direction is used per map. The project does not add mirror declarations or insert mirror-filled observations. FAOSTAT itself can estimate missing records using partner data and other inputs. The original flags remain visible. Import/export differences can arise from valuation, partner attribution, timing and re-exports.

National totals come from FAOSTAT Crops and livestock products (TCL). TM and TCL have different release dates. The tool compares their published figures and surfaces mismatches. World and regional rows remain visible as source rows and are excluded from country rankings and known-partner sums. The World figure is FAO's separately published TCL observation. Its value cannot be inferred by adding the visible rankings.

## Measures and indicators

- Value is current nominal thousands of US dollars. Quantity uses metric tonnes. Alternative quantity units would require a documented conversion and are excluded. A null or absent record denotes an unavailable observation, while a numeric zero is shown as reported. Negative corrections remain in the data and are excluded from the nonnegative choropleth and flow widths.
- Partner share divides a bilateral observation by a positive corresponding national figure. Balances subtract imports from exports with both observations present. Annual change uses the previous calendar year and a positive baseline, with gaps visible in the trend and annual table.
- Identified partner coverage divides the sum of numeric current-country and territory observations by the corresponding positive TCL total. Coverage over 100% indicates a mismatch. Differences within 0.000000001 percentage points of equality are treated as floating-point roundoff.
- Conditional HHI uses the known-partner sum as denominator and sums squared fractions. Top-three share uses the national denominator. Both require 90–100% coverage, a positive known sum and nonnegative observations. This pilot threshold limits interpretation with a material unobserved share. Even high aggregate coverage can hide differences between specific partner values.
- The ranking population is the current-country and territory areas with numeric eligible observations. Ties share rank and sort deterministically by source code. The visible top-N list does not alter the CSV or coverage calculation. Paddy and milled rice use distinct codes and are not aggregated.
- Flow width is a linear function of the square root of each rendered value relative to the largest rendered value. The omitted share is based on identified trade and includes links excluded by the display limit or missing geometry. Routes are schematic great-circle connections. Date-line crossings are clipped by the projection.
- The choropleth uses five equal intervals on the selected linear or log(1+x) scale. The breaks depend on the maximum for the current selection. Zero uses the lightest bin and grey indicates no eligible mapped magnitude. Scale selection is stored in the shareable URL.
- The default year is the latest year with observations in both TM and TCL for wheat. In the reviewed releases it is 2024 and Egypt's wheat import value has 100% identified coverage. The year selector marks years present in only one source as partial. Local gaps remain visible within globally available years.

## Food balances and scenarios

The separate Food Balances panel uses published production, imports and exports from a single FAOSTAT product, area and year, in thousands of tonnes. Import dependency is imports divided by P + M − X, and self-sufficiency is production divided by the same denominator. Positive denominators and nonnegative inputs are required. Ratios above 100% remain visible. FAO's domestic supply series can differ because stock variations enter the official balance. Its published total and stock variation are shown for context. The FBS product groups may cover equivalent products beyond the selected trade item, including rice and products. The tool does not calculate food insecurity or adequacy from these ratios. [FAO food balance sheets handbook](https://www.fao.org/4/X9892E/X9892e01.htm)

Supplier exposure is one observed bilateral import multiplied by the selected reduction percentage. The share divides by the corresponding national import total. No behavioural response or alternative supplier capacity is modelled. This arithmetic scenario applies to the selected measure and year, with the same qualifications as the underlying TM/TCL pair.

## Comparisons and regional summaries

Country comparisons share the active year, direction, commodity and unit. Balance is shown for each selected reporter. The Change map subtracts the preceding calendar year's TCL observation from the current one. It uses a symmetric diverging scale, with the outer colours reserved for magnitudes above half the current maximum. Observations without both years stay grey. The change CSV includes the baseline and its flag. Year playback advances through available years and pauses on manual filter changes, browser history navigation or when the document is hidden.

Regional groups use the five main UN M49 geographic regions. Regional figures sum only numeric reporter-to-partner records within the active matrix perspective. The figures exclude aggregate source records, unidentified or unmapped areas, and self-pairs. The within and outside shares divide by the mapped bilateral total for each reporter region. The aggregate coverage column separately divides mapped bilateral trade by the sum of available TCL country totals. Differences and missing national reporters limit the interpretation of these sums. FAOSTAT code 214 is assigned to Asia for this calculation. [UN M49 geographic regions](https://unstats.un.org/unsd/methodology/m49/)

The matched unit value converts the same FAOSTAT observation's nominal value to USD, then divides by its positive tonnage. Both source flags can be inspected. Changes can reflect product composition and trading conditions. Unit values are ratios of recorded values and quantities.

The mirror panel compares the two reported observations for the same movement. Absolute discrepancy is the absolute value of exports minus imports. The signed symmetric difference is 200 × (exports − imports) / (exports + imports) for nonnegative values with a positive sum. Missing declarations remain unavailable and mirror values never replace selected observations.

Annual tables include conditional HHI when partner coverage passes the same checks as the profile. The scenario lists other exporters by observed national exports for the selected item, year and measure. Their volumes do not establish spare capacity or feasibility. The downloadable country brief includes source releases, flags, partner shares and the current filter URL.
