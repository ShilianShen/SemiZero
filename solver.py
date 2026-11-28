"""Bounded input grammar and exact solving for the initial SemiZero prototype."""

import re
import sympy as sp


class InputError(ValueError):
    pass


class Parser:
    """Parse only arithmetic; never evaluate Python or arbitrary SymPy input."""

    def __init__(self, source, symbols):
        if not isinstance(source, str) or len(source) > 600:
            raise InputError("The expression must be text with at most 600 characters.")
        self.tokens = []
        pos = 0
        source = source.strip()
        while pos < len(source):
            match = re.match(r"\s*(\d+(?:\.\d+)?|[A-Za-z]+|\*\*|[+*/^()\-])", source[pos:])
            if not match:
                raise InputError(f"Unrecognized character at position {pos + 1}. Use explicit * for multiplication and standard parentheses.")
            self.tokens.append(match[1])
            pos += match.end()
        if not self.tokens or len(self.tokens) > 120:
            raise InputError("The expression is empty or too complex (at most 120 tokens).")
        self.i = 0
        self.symbols = symbols
        self.exclusions = []

    def bounded(self, result):
        # Stop repeated powers from constructing enormous exact integers.
        for number in result.atoms(sp.Integer):
            if abs(int(number)).bit_length() > 2048:
                raise InputError("The value is too large. Simplify the expression.")
        if sp.count_ops(result) > 160:
            raise InputError("The expression is too complex. Simplify it and try again.")
        return result

    def peek(self):
        return self.tokens[self.i] if self.i < len(self.tokens) else None

    def pop(self):
        token = self.peek()
        if token is None:
            raise InputError("The expression is incomplete. Check parentheses and operators.")
        self.i += 1
        return token

    def parse(self):
        result = self.add()
        if self.peek() is not None:
            raise InputError(f"Unexpected token {self.peek()}. Write multiplication explicitly, such as 2*x.")
        return result

    def add(self):
        result = self.mul()
        while self.peek() in ("+", "-"):
            op = self.pop()
            other = self.mul()
            result = self.bounded(result + other if op == "+" else result - other)
        return result

    def mul(self):
        result = self.unary()
        while self.peek() in ("*", "/"):
            op = self.pop()
            other = self.unary()
            if op == "/":
                if other == 0:
                    raise InputError("The expression contains division by zero.")
                self.exclusions.append(other)
                result /= other
            else:
                result *= other
            self.bounded(result)
        return result

    def unary(self):
        if self.peek() in ("+", "-"):
            return (-1 if self.pop() == "-" else 1) * self.unary()
        return self.power()

    def power(self):
        result = self.atom()
        if self.peek() in ("^", "**"):
            self.pop()
            exponent = self.unary()
            if exponent.is_Integer is not True or abs(exponent) > 8:
                raise InputError("This version supports integer powers from -8 to 8. Use sqrt(...) for square roots.")
            if exponent < 0:
                if result == 0:
                    raise InputError("Zero cannot be raised to a negative integer power.")
                self.exclusions.append(result)
            result = self.bounded(result ** exponent)
        return result

    def atom(self):
        token = self.pop()
        if token == "(":
            result = self.add()
            if self.pop() != ")":
                raise InputError("Parentheses do not match.")
            return result
        if token == "sqrt":
            if self.pop() != "(":
                raise InputError("Write square roots as sqrt(...).")
            arg = self.add()
            if self.pop() != ")":
                raise InputError("Parentheses in sqrt do not match.")
            if arg.is_nonnegative is False:
                raise InputError("The argument of a real square root must be nonnegative.")
            if arg.free_symbols:
                raise InputError("Radicals containing the variable are not supported yet. Use sqrt(...) only for real algebraic constants.")
            return sp.sqrt(arg)
        if re.fullmatch(r"\d+(?:\.\d+)?", token):
            if len(token) > 12:
                raise InputError("Each numeric literal may contain at most 12 characters.")
            return sp.Rational(token)
        if token in self.symbols:
            return self.symbols[token]
        raise InputError(f"Unknown symbol {token}. Define parameters first; sqrt is the only supported named operation.")


def expression(source, symbols):
    parser = Parser(source, symbols)
    return parser.parse(), parser.exclusions


def inputs(data):
    variable = data.get("variable", "x").strip()
    if not re.fullmatch(r"[A-Za-z]{1,12}", variable) or variable in ("sqrt", "R", "inf", "and"):
        raise InputError("The variable must contain 1 to 12 English letters and cannot be a reserved word.")
    x = sp.Symbol(variable, real=True)
    symbols = {variable: x}
    params = []
    source = data.get("parameters", "")
    if not isinstance(source, str) or len(source) > 1200:
        raise InputError("Parameter definitions are too long.")
    lines = [line.strip() for line in source.splitlines() if line.strip()]
    if len(lines) > 6:
        raise InputError("This version supports at most 6 parameters.")
    for line in lines:
        match = re.fullmatch(r"([A-Za-z]{1,12})\s*=\s*(.+)", line)
        if not match:
            raise InputError("Define one parameter per line, such as a = sqrt(2).")
        name, value = match.groups()
        if name in symbols or name in ("sqrt", "R", "inf", "and"):
            raise InputError(f"Parameter name {name} is duplicated or reserved.")
        number, _ = expression(value, {k: v for k, v in symbols.items() if k != variable})
        if number.is_algebraic is not True or number.is_real is not True or number.is_finite is not True:
            raise InputError(f"Parameter {name} must be a finite real algebraic number.")
        symbols[name] = number
        params.append({"name": name, "latex": sp.latex(number)})
    f, exclusions = expression(data.get("expression", ""), symbols)
    domain = sp.S.Reals
    domain_text = data.get("domain", "R").strip()
    if len(domain_text) > 600:
        raise InputError("The domain condition is too long.")
    if domain_text not in ("", "R", "ℝ"):
        for clause in re.split(r"\s*(?:\band\b|&&|∧)\s*", domain_text):
            clause = clause.replace("≥", ">=").replace("≤", "<=")
            match = re.fullmatch(re.escape(variable) + r"\s*(<=|>=|<|>|==|=)\s*(.+)", clause)
            if not match:
                raise InputError(f"Write the domain as {variable} >= 0 and {variable} < 3, or R.")
            op, rhs = match.groups()
            bound, _ = expression(rhs, {k: v for k, v in symbols.items() if k != variable})
            if bound.is_real is not True or bound.is_finite is not True:
                raise InputError("Interval endpoints must be finite real numbers.")
            region = {">": lambda: sp.Interval.open(bound, sp.oo),
                      ">=": lambda: sp.Interval(bound, sp.oo),
                      "<": lambda: sp.Interval.open(-sp.oo, bound),
                      "<=": lambda: sp.Interval(-sp.oo, bound),
                      "=": lambda: sp.FiniteSet(bound),
                      "==": lambda: sp.FiniteSet(bound)}[op]()
            domain = domain.intersect(region)
    return x, f, exclusions, domain, params


def polynomial(expr, x):
    try:
        poly = sp.Poly(expr, x)
    except sp.PolynomialError:
        raise InputError("This algorithm supports only univariate polynomials and rational expressions. Variable radicals and piecewise mappings are not supported yet.") from None
    if poly.degree() > 2:
        raise InputError("The simplified numerator, denominator, and original denominator restrictions must have degree at most two.")
    return poly


def real_roots(poly):
    if poly.is_zero:
        return sp.S.Reals
    if poly.degree() == 0:
        return sp.S.EmptySet
    # Degree <= 2 with real algebraic coefficients: exact formulas suffice.
    roots = sp.solve(poly.as_expr(), poly.gen)
    if any(root.is_real is None for root in roots):
        raise InputError("The candidate roots could not be certified as real or nonreal. Simplify the parameters and try again.")
    return sp.FiniteSet(*[r for r in roots if r.is_real is True])


def solve(data, preview=False):
    x, f, exclusions, domain, params = inputs(data)
    base = {"formula": sp.latex(f), "domain": sp.latex(domain), "parameters": params}
    if preview:
        return base
    numerator, denominator = sp.fraction(sp.cancel(f))
    p, q = polynomial(numerator, x), polynomial(denominator, x)
    holes = sp.S.EmptySet
    for restriction in exclusions + [denominator]:
        n, _ = sp.fraction(sp.cancel(restriction))
        holes = holes.union(real_roots(polynomial(n, x)))
    effective = domain - holes
    candidates = real_roots(p)
    result = candidates.intersect(effective)
    steps = [
        {"title": "Parse the expression and parameters", "text": "Parse explicit arithmetic syntax. Treat decimals as exact rational numbers and retain radicals in parameters.", "latex": rf"F({sp.latex(x)}) = {sp.latex(f)}"},
        {"title": "Check algorithm applicability", "text": "Coefficients are real algebraic numbers. The simplified numerator, denominator, and original denominator restrictions have degree at most two.", "latex": rf"N({x})={sp.latex(p.as_expr())},\quad D({x})={sp.latex(q.as_expr())}"},
        {"title": "Determine the effective domain", "text": "Intersect with the specified interval and exclude every original denominator zero. Cancellation does not restore undefined points.", "latex": rf"\Omega = {sp.latex(effective)}"},
        {"title": "Reduce to numerator roots", "text": "The denominator is nonzero on the effective domain, so solve for the zeros of the numerator.", "latex": rf"{sp.latex(p.as_expr())}=0"},
    ]
    if p.degree() == 2:
        a, b, c = p.all_coeffs()
        delta = sp.simplify(b*b - 4*a*c)
        steps.append({"title": "Compute the discriminant and real roots", "text": "Apply the quadratic formula. A negative discriminant gives no real roots; retain a repeated root only once.", "latex": rf"\Delta={sp.latex(delta)},\qquad C={sp.latex(candidates)}"})
    else:
        steps.append({"title": "Find real candidate solutions", "text": "Solve linear equations directly. An identically zero mapping admits all real candidates; a nonzero constant has no zeros.", "latex": rf"C={sp.latex(candidates)}"})
    steps.append({"title": "Filter candidates and return the solution set", "text": "Retain candidates in the effective domain to obtain the exact set of real roots.", "latex": rf"Z = C\cap\Omega = {sp.latex(result)}"})
    approximations = []
    if isinstance(result, sp.FiniteSet):
        approximations = [{"exact": sp.latex(root), "decimal": str(sp.N(root, 10))} for root in sorted(result, key=lambda r: float(r))]
    return {**base, "steps": steps, "result": sp.latex(result), "empty": result == sp.S.EmptySet,
            "approximations": approximations, "effective_domain": sp.latex(effective)}
