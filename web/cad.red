% Exact CAD entry point and trace export for the embedded REDUCE engine.
% REDUCE/Redlog supplies projection, algebraic real-root isolation, lifting,
% truth propagation, and solution-formula construction.

symbolic;
fluid '(sz_cell_count sz_cell_limit);

procedure sz_sample(a);
  begin scalar d, iv;
    d := anu_dp(a); iv := anu_iv(a);
    return {aex_mvar(d), prepsq(aex_ex(d)), prepsq(iv_lb(iv)), prepsq(iv_rb(iv))}
  end;

procedure sz_cell(tree);
  begin scalar cell;
    cell := atree_rootcell tree;
    return {acell_getidx cell, acell_gettv cell,
      for each a in reverse acell_getsp cell collect sz_sample a,
      for each child in atree_childl tree collect sz_cell child}
  end;

procedure sz_run(formula, desired_free);
  begin scalar cd, factors, cells, result, variables, prefix, extras, derivs, done, attempts, variable, d, freevars, prjord, boundvars, ordered_free;
    formula := cl_pnf(rl_simp formula);
    if formula eq 'true or formula eq 'false then <<
      prin2t "SZ_PAYLOAD_BEGIN";
      prin2t {'semizero, nil, nil, nil, formula, nil, nil};
      prin2t "SZ_PAYLOAD_END";
      return nil
    >>;
    attempts := 0;
    while not done and attempts < 3 do <<
      attempts := attempts + 1;
      freevars := cl_fvarl1 formula;
      boundvars := for each x in car ofsf_mkvarl formula join
        if not memq(x, freevars) then {x};
      ordered_free := for each x in desired_free join if memq(x, freevars) then {x};
      prjord := append(boundvars, reverse ordered_free);
      cd := ofsf_cadpreparation(formula, prjord, extras);
      variables := caddata_varl cd;
      if length variables > 16 then rederr "SZ_VARIABLE_LIMIT";
      prin2t "SZ_PROGRESS_PROJECTION";
      ofsf_cadprojection cd;
      factors := for i := 1:caddata_r cd collect
        for each p in caddata_ffj(cd,i) collect prepf p;
      if (for each layer in factors sum length layer) > 256 then
        rederr "SZ_PROJECTION_LIMIT";
      prin2t "SZ_PROGRESS_LIFTING";
      ofsf_cadextension cd;
      prefix := for each item in caddata_qal cd collect {car item,cdr item};
      prin2t "SZ_PROGRESS_FORMULA";
      ofsf_solutionformula cd;
      done := caddata_phiprime cd neq 'undefined;
      % Serialize only a successful attempt, before restoring the variable order.
      if done then cells := sz_cell caddata_dd cd;
      if not done then <<
        % A sign-invariant CAD need not be projection definable. Add derivative
        % factors to distinguish cells with the same original sign signature,
        % then recompute projection and lifting instead of returning the input.
        derivs := nil;
        for i := 1:caddata_r cd do
          for each p in caddata_ffj(cd,i) do <<
            variable := mvar p;
            d := p;
            while not domainp d do <<
              derivs := prepf d . derivs;
              d := numr simp {'df,prepf d,variable}
            >>
          >>
      >>;
      result := ofsf_cadfinish cd;
      if not done then extras := for each p in derivs collect numr simp p
    >>;
    prin2t "SZ_PAYLOAD_BEGIN";
    prin2t {'semizero, variables, factors, cells,
      rl_prepfof cdr result, car result, prefix};
    prin2t "SZ_PAYLOAD_END";
    return nil
  end;

% Bounded validity checks for optional output simplification. A proof run does
% not replace the user's CAD or its exported trace and does not need SFC.
procedure sz_check1(formula);
  begin scalar cd, sz_cell_count, sz_cell_limit, !*rlcadtrimtree;
    sz_cell_count := 0;
    sz_cell_limit := 256;
    !*rlcadtrimtree := t;
    formula := cl_pnf(rl_simp formula);
    for each variable in cl_fvarl1 formula do formula := {'all, variable, formula};
    formula := cl_pnf formula;
    if formula eq 'true or formula eq 'false then return formula;
    cd := ofsf_cadpreparation(formula, nil, nil);
    if length caddata_varl cd > 3 then return 'unknown;
    ofsf_cadprojection cd;
    if (for i := 1:caddata_r cd sum length caddata_ffj(cd,i)) > 64 then return 'unknown;
    ofsf_cadextension cd;
    return acell_gettv atree_rootcell caddata_dd cd
  end;

procedure sz_check_result(formula);
  begin scalar saved, result;
    saved := kord!*;
    result := errorset(list('sz_check1, mkquote formula), nil, nil);
    setkorder saved;
    return if atom result then 'unknown else car result
  end;

procedure sz_check(formula);
  begin scalar result;
    result := sz_check_result formula;
    prin2t "SZ_PAYLOAD_BEGIN";
    prin2t result;
    prin2t "SZ_PAYLOAD_END"
  end;

procedure sz_check_many(formulas);
  begin scalar results;
    % Each proposition has its own limits and variable-order restoration.
    results := for each formula in formulas collect sz_check_result formula;
    prin2t "SZ_PAYLOAD_BEGIN";
    prin2t results;
    prin2t "SZ_PAYLOAD_END"
  end;

% Bound the visited CAD tree before its serialized trace can become excessive.
lisp copyd('sz_original_ptoc, 'ofsf_ptoc)$
procedure ofsf_ptoc(cell, psi, cd);
  <<
    sz_cell_count := sz_cell_count + 1;
    if sz_cell_count > (if sz_cell_limit then sz_cell_limit else 4096) then
      rederr "SZ_CELL_LIMIT";
    sz_original_ptoc(cell, psi, cd)
  >>;

lisp prin2t "SZ_SETUP_READY"$
