import React from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { RouterProvider } from "react-router-dom";

import router from "./router";
import store from "./app/store";
import setupAxiosInterceptors from "./api/axiosInterceptor";

import "./index.css";

// Register interceptors before rendering the application.
setupAxiosInterceptors(store);

createRoot(document.getElementById("root")).render(
	<React.StrictMode>
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>
	</React.StrictMode>
);