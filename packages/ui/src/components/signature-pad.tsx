"use client";

import { type PointerEvent, useRef } from "react";

const WIDTH = 500;
const HEIGHT = 180;

function SignaturePad({
	label,
	clearLabel,
	onChange,
}: {
	label: string;
	clearLabel: string;
	onChange: (dataUrl: string | null) => void;
}) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const drawing = useRef(false);

	const context = () => canvas.current?.getContext("2d") ?? null;

	const position = (event: PointerEvent<HTMLCanvasElement>) => {
		const box = event.currentTarget.getBoundingClientRect();

		return [
			((event.clientX - box.left) / box.width) * WIDTH,
			((event.clientY - box.top) / box.height) * HEIGHT,
		] as const;
	};

	const stop = () => {
		if (!drawing.current) return;
		drawing.current = false;
		onChange(canvas.current?.toDataURL("image/png") ?? null);
	};

	return (
		<div data-slot="signature-pad" className="flex flex-col items-start gap-1">
			<canvas
				ref={canvas}
				width={WIDTH}
				height={HEIGHT}
				aria-label={label}
				role="img"
				className="w-full max-w-md touch-none rounded-md border bg-white"
				onPointerDown={(event) => {
					const pen = context();
					if (!pen) return;
					event.currentTarget.setPointerCapture(event.pointerId);
					drawing.current = true;
					pen.lineWidth = 2;
					pen.lineCap = "round";
					pen.lineJoin = "round";
					pen.strokeStyle = "black";
					pen.beginPath();
					pen.moveTo(...position(event));
				}}
				onPointerMove={(event) => {
					const pen = context();
					if (!drawing.current || !pen) return;
					pen.lineTo(...position(event));
					pen.stroke();
				}}
				onPointerUp={stop}
				onPointerCancel={stop}
			/>
			<button
				type="button"
				className="text-muted-foreground text-sm underline-offset-4 hover:underline"
				onClick={() => {
					context()?.clearRect(0, 0, WIDTH, HEIGHT);
					onChange(null);
				}}
			>
				{clearLabel}
			</button>
		</div>
	);
}

export { SignaturePad };
