"use client";

import { Button } from "@crm/ui/components/button";
import {
	type PointerEvent,
	type ReactNode,
	useCallback,
	useEffect,
	useRef,
} from "react";

function SignaturePad({
	label,
	clearLabel,
	onChange,
	action,
}: {
	label: string;
	clearLabel: string;
	onChange: (dataUrl: string | null) => void;
	action?: ReactNode;
}) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const drawing = useRef(false);
	const onChangeRef = useRef(onChange);
	onChangeRef.current = onChange;

	const context = () => canvas.current?.getContext("2d") ?? null;

	const fit = useCallback(() => {
		const element = canvas.current;
		if (!element) return;
		const box = element.getBoundingClientRect();
		const ratio = window.devicePixelRatio || 1;
		const width = Math.round(box.width * ratio);
		const height = Math.round(box.height * ratio);
		if (element.width === width && element.height === height) return;
		element.width = width;
		element.height = height;
		onChangeRef.current(null);
	}, []);

	useEffect(() => {
		fit();
		const element = canvas.current;
		if (!element || typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(fit);
		observer.observe(element);
		return () => observer.disconnect();
	}, [fit]);

	const position = (event: PointerEvent<HTMLCanvasElement>) => {
		const element = event.currentTarget;
		const box = element.getBoundingClientRect();

		return [
			((event.clientX - box.left) / box.width) * element.width,
			((event.clientY - box.top) / box.height) * element.height,
		] as const;
	};

	const stop = () => {
		if (!drawing.current) return;
		drawing.current = false;
		onChange(canvas.current?.toDataURL("image/png") ?? null);
	};

	return (
		<div data-slot="signature-pad" className="flex w-full flex-col gap-4">
			<canvas
				ref={canvas}
				aria-label={label}
				role="img"
				className="h-60 w-full touch-none select-none overscroll-contain rounded-md border border-input bg-white"
				onPointerDown={(event) => {
					const pen = context();
					if (!pen) return;
					event.preventDefault();
					event.currentTarget.setPointerCapture(event.pointerId);
					drawing.current = true;
					pen.lineWidth = 2 * (window.devicePixelRatio || 1);
					pen.lineCap = "round";
					pen.lineJoin = "round";
					pen.strokeStyle = "black";
					pen.beginPath();
					pen.moveTo(...position(event));
				}}
				onPointerMove={(event) => {
					const pen = context();
					if (!drawing.current || !pen) return;
					event.preventDefault();
					pen.lineTo(...position(event));
					pen.stroke();
				}}
				onPointerUp={stop}
				onPointerCancel={stop}
			/>
			<div className="flex flex-wrap items-center gap-4">
				<Button
					type="button"
					variant="outline"
					onClick={() => {
						const element = canvas.current;
						if (element)
							context()?.clearRect(0, 0, element.width, element.height);
						onChange(null);
					}}
				>
					{clearLabel}
				</Button>
				{action}
			</div>
		</div>
	);
}

export { SignaturePad };
