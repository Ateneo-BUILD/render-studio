from manim import *
import numpy as np


class WilcoxonSignedRankTest(Scene):
    def construct(self):
        # ── Color palette ──
        TITLE_COLOR = BLUE
        HIGHLIGHT = YELLOW
        POS_COLOR = GREEN
        NEG_COLOR = RED
        ZERO_COLOR = GRAY

        # ── Data ──
        participants = list(range(1, 11))
        pre_scores =  [2, 3, 4, 1, 3, 2, 5, 3, 4, 2]
        post_scores = [4, 3, 5, 3, 4, 3, 5, 4, 3, 4]
        diffs = [post - pre for pre, post in zip(pre_scores, post_scores)]

        # ─────────────────────────────────────────────
        # STEP 1 — Title
        # ─────────────────────────────────────────────
        title = Text("Wilcoxon Signed-Rank Test", font_size=48, color=TITLE_COLOR)
        subtitle = Text("A Non-Parametric Alternative to the Paired t-Test",
                        font_size=28, color=WHITE)
        subtitle.next_to(title, DOWN, buff=0.4)

        self.play(Write(title), run_time=1.5)
        self.play(FadeIn(subtitle, shift=UP * 0.3), run_time=1)
        self.wait(1.5)

        # ─────────────────────────────────────────────
        # STEP 2 — Description
        # ─────────────────────────────────────────────
        self.play(FadeOut(title), FadeOut(subtitle))

        desc_title = Text("What does this test do?", font_size=40, color=TITLE_COLOR)
        desc_title.to_edge(UP, buff=0.5)

        desc_lines = [
            "We survey 10 participants before and after a training workshop.",
            "Each rates their confidence on a 5-point Likert scale:",
            "  1 = Strongly Disagree  …  5 = Strongly Agree",
            "",
            "Hypotheses:",
            "  H₀: The training has no effect (median difference = 0)",
            "  H₁: The training changes confidence (median difference ≠ 0)",
        ]
        desc_group = VGroup(*[
            Text(line, font_size=24) for line in desc_lines
        ]).arrange(DOWN, aligned_edge=LEFT, buff=0.25)
        desc_group.next_to(desc_title, DOWN, buff=0.5)

        self.play(Write(desc_title))
        for line_mob in desc_group:
            self.play(FadeIn(line_mob, shift=RIGHT * 0.2), run_time=0.5)
        self.wait(2)
        self.play(FadeOut(desc_title), FadeOut(desc_group))

        # ─────────────────────────────────────────────
        # STEP 3 — Raw data table
        # ─────────────────────────────────────────────
        step3_title = Text("Step 1: Collect Paired Observations", font_size=36, color=TITLE_COLOR)
        step3_title.to_edge(UP, buff=0.4)

        header_raw = ["P", "Pre", "Post"]
        rows_raw = [[str(p), str(pre), str(post)]
                     for p, pre, post in zip(participants, pre_scores, post_scores)]

        table_raw = Table(
            rows_raw,
            col_labels=[Text(h, font_size=22, weight=BOLD) for h in header_raw],
            include_outer_lines=True,
        ).scale(0.55)
        table_raw.next_to(step3_title, DOWN, buff=0.5)

        self.play(Write(step3_title))
        self.play(FadeIn(table_raw), run_time=1.5)
        self.wait(2)
        self.play(FadeOut(table_raw), FadeOut(step3_title))

        # ─────────────────────────────────────────────
        # STEP 4 — Compute differences
        # ─────────────────────────────────────────────
        step4_title = Text("Step 2: Compute Differences (Post − Pre)", font_size=36, color=TITLE_COLOR)
        step4_title.to_edge(UP, buff=0.4)

        header_diff = ["P", "Pre", "Post", "d"]
        rows_diff = [[str(p), str(pre), str(post), str(d)]
                      for p, pre, post, d in zip(participants, pre_scores, post_scores, diffs)]

        table_diff = Table(
            rows_diff,
            col_labels=[Text(h, font_size=22, weight=BOLD) for h in header_diff],
            include_outer_lines=True,
        ).scale(0.5)
        table_diff.next_to(step4_title, DOWN, buff=0.5)

        self.play(Write(step4_title))
        self.play(FadeIn(table_diff), run_time=1.5)

        # Highlight difference column
        for i in range(1, 11):
            entry = table_diff.get_entries((i + 1, 4))
            d_val = diffs[i - 1]
            if d_val > 0:
                color = POS_COLOR
            elif d_val < 0:
                color = NEG_COLOR
            else:
                color = ZERO_COLOR
            self.play(entry.animate.set_color(color), run_time=0.2)

        legend = VGroup(
            Text("Green = Improvement", font_size=20, color=POS_COLOR),
            Text("Red = Decline", font_size=20, color=NEG_COLOR),
            Text("Gray = No Change (excluded)", font_size=20, color=ZERO_COLOR),
        ).arrange(DOWN, aligned_edge=LEFT, buff=0.15)
        legend.next_to(table_diff, DOWN, buff=0.4)
        self.play(FadeIn(legend))
        self.wait(2)
        self.play(FadeOut(table_diff), FadeOut(step4_title), FadeOut(legend))

        # ─────────────────────────────────────────────
        # STEP 5 — Rank absolute differences
        # ─────────────────────────────────────────────
        step5_title = Text("Step 3: Rank |d| (exclude zeros, handle ties)", font_size=36, color=TITLE_COLOR)
        step5_title.to_edge(UP, buff=0.4)

        # Compute ranks with tie averaging (exclude zeros)
        nonzero = [(i, diffs[i]) for i in range(10) if diffs[i] != 0]
        abs_diffs = [(idx, d, abs(d)) for idx, d in nonzero]
        # Sort by abs diff
        abs_diffs_sorted = sorted(abs_diffs, key=lambda x: x[2])

        # Assign ranks with tie averaging
        ranks = {}
        i = 0
        while i < len(abs_diffs_sorted):
            j = i
            while j < len(abs_diffs_sorted) and abs_diffs_sorted[j][2] == abs_diffs_sorted[i][2]:
                j += 1
            avg_rank = (i + 1 + j) / 2.0
            for k in range(i, j):
                ranks[abs_diffs_sorted[k][0]] = avg_rank
            i = j

        header_rank = ["P", "d", "|d|", "Rank"]
        rows_rank = []
        for idx, d, ad in abs_diffs_sorted:
            r = ranks[idx]
            r_str = str(int(r)) if r == int(r) else f"{r:.1f}"
            rows_rank.append([str(idx + 1), str(d), str(ad), r_str])

        table_rank = Table(
            rows_rank,
            col_labels=[Text(h, font_size=22, weight=BOLD) for h in header_rank],
            include_outer_lines=True,
        ).scale(0.55)
        table_rank.next_to(step5_title, DOWN, buff=0.5)

        self.play(Write(step5_title))
        self.play(FadeIn(table_rank), run_time=1.5)

        # Color the d column entries
        for row_i, (idx, d, ad) in enumerate(abs_diffs_sorted):
            entry = table_rank.get_entries((row_i + 2, 2))
            color = POS_COLOR if d > 0 else NEG_COLOR
            self.play(entry.animate.set_color(color), run_time=0.15)

        self.wait(2)
        self.play(FadeOut(table_rank), FadeOut(step5_title))

        # ─────────────────────────────────────────────
        # STEP 6 — W+ and W-
        # ─────────────────────────────────────────────
        step6_title = Text("Step 4: Compute W⁺ and W⁻", font_size=36, color=TITLE_COLOR)
        step6_title.to_edge(UP, buff=0.4)

        w_plus = sum(ranks[idx] for idx, d in nonzero if d > 0)
        w_minus = sum(ranks[idx] for idx, d in nonzero if d < 0)

        # Show positive ranks
        pos_parts = [f"{ranks[idx]:.1f}" if ranks[idx] != int(ranks[idx]) else str(int(ranks[idx]))
                     for idx, d in nonzero if d > 0]
        neg_parts = [f"{ranks[idx]:.1f}" if ranks[idx] != int(ranks[idx]) else str(int(ranks[idx]))
                     for idx, d in nonzero if d < 0]

        w_plus_str = " + ".join(pos_parts)
        w_minus_str = " + ".join(neg_parts) if neg_parts else "0"

        wp_label = MathTex(r"W^{+}", r"=", w_plus_str, r"=", str(int(w_plus) if w_plus == int(w_plus) else w_plus),
                           font_size=36, color=POS_COLOR)
        wm_label = MathTex(r"W^{-}", r"=", w_minus_str if neg_parts else "0", r"=",
                           str(int(w_minus) if w_minus == int(w_minus) else w_minus),
                           font_size=36, color=NEG_COLOR)

        w_group = VGroup(wp_label, wm_label).arrange(DOWN, buff=0.5, aligned_edge=LEFT)
        w_group.move_to(ORIGIN)

        n_eff = len(nonzero)
        n_label = MathTex(r"n = " + str(n_eff) + r" \text{ (non-zero pairs)}", font_size=32)
        n_label.next_to(w_group, UP, buff=0.6)

        w_stat = min(w_plus, w_minus)
        w_val_str = str(int(w_stat) if w_stat == int(w_stat) else w_stat)
        w_test = MathTex(r"W = \min(W^{+}, W^{-}) = " + w_val_str, font_size=36, color=HIGHLIGHT)
        w_test.next_to(w_group, DOWN, buff=0.6)

        self.play(Write(step6_title))
        self.play(Write(n_label), run_time=0.8)
        self.play(Write(wp_label), run_time=1.2)
        self.play(Write(wm_label), run_time=1.2)
        self.wait(0.5)
        self.play(Write(w_test), run_time=1)
        self.wait(2)
        self.play(FadeOut(step6_title), FadeOut(n_label), FadeOut(w_group), FadeOut(w_test))

        # ─────────────────────────────────────────────
        # STEP 7 — Conclusion
        # ─────────────────────────────────────────────
        # Critical value for n=9 (excluding 1 zero pair), α=0.05 two-tailed is W_crit = 6
        w_crit = 6 if n_eff == 9 else 8  # standard table values

        conc_title = Text("Step 5: Decision", font_size=40, color=TITLE_COLOR)
        conc_title.to_edge(UP, buff=0.5)

        comparison = MathTex(
            r"W = " + w_val_str + r",\quad W_{\text{crit}}(" + f"n={n_eff}" + r", \alpha=0.05) = " + str(w_crit),
            font_size=34
        )
        comparison.next_to(conc_title, DOWN, buff=0.6)

        reject = w_stat <= w_crit
        if reject:
            decision_text = Text("W ≤ W_crit  →  Reject H₀", font_size=32, color=POS_COLOR)
            interpret = Text(
                "The training significantly changed participants' confidence.",
                font_size=26, color=WHITE
            )
        else:
            decision_text = Text("W > W_crit  →  Fail to Reject H₀", font_size=32, color=NEG_COLOR)
            interpret = Text(
                "Insufficient evidence that the training changed confidence.",
                font_size=26, color=WHITE
            )

        decision_text.next_to(comparison, DOWN, buff=0.6)
        interpret.next_to(decision_text, DOWN, buff=0.4)

        box = SurroundingRectangle(VGroup(decision_text, interpret), buff=0.3, color=HIGHLIGHT, corner_radius=0.1)

        self.play(Write(conc_title))
        self.play(Write(comparison), run_time=1)
        self.wait(0.5)
        self.play(Write(decision_text), run_time=1)
        self.play(FadeIn(interpret, shift=UP * 0.2))
        self.play(Create(box))
        self.wait(1)

        # Summary recap
        summary = VGroup(
            Text(f"Sample size (non-zero): n = {n_eff}", font_size=22),
            Text(f"W⁺ = {int(w_plus)},  W⁻ = {int(w_minus)}", font_size=22),
            Text(f"Test statistic: W = {int(w_stat)}", font_size=22),
            Text(f"Critical value: W_crit = {w_crit}  (α = 0.05, two-tailed)", font_size=22),
        ).arrange(DOWN, aligned_edge=LEFT, buff=0.2)
        summary.next_to(box, DOWN, buff=0.5)

        self.play(FadeIn(summary, shift=UP * 0.3), run_time=1)
        self.wait(3)

        # Final fade
        self.play(*[FadeOut(mob) for mob in self.mobjects], run_time=1.5)

        # Closing
        thanks = Text("Thank you!", font_size=48, color=TITLE_COLOR)
        self.play(Write(thanks))
        self.wait(2)
        self.play(FadeOut(thanks))
